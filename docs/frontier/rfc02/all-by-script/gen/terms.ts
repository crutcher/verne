// Reuse the typed quotation. A closure holds its local variables and type
// arguments. Reducing only the head preserves sharing of lets and keeps
// unsupported branches out of the code that reaches a return.
import {T, arr, head, show, subst, j, tail, nat, list, bool, option, unit, generic, data, records, ctors, fn, raw} from "../../same-state/gen/core"
import {name, type, signature, ty, after} from "../../same-state/gen/types"
import {Node, compile} from "../../same-state/gen/quote"
import {fields, fold, intro, recordTag} from "../../same-state/gen/alphabet"
import {base, rt, ident, judge, effect, ask} from "./data"

export const state=j("State.State"), got=j("Verbs.Got"), ref=j("State.Ref"), val=j("State.Val")
export const perform=j("Verbs.perform")
export const builtins=new Map<string,string>(), folds=new Map<string,string>()
export const getters=new Map<string,string>(), packs=new Map<string,string>()
for(const [d,ds] of data){
    if(d.startsWith('"julia.')||[nat,list,bool,option,'"Prim.Native.Nat.Ordering"'].includes(d)){
        folds.set(fold(d),d)
        for(const c of ds)builtins.set(intro(c.key),c.key)
    }
}
for(const [d,fs] of records)if(d.startsWith('"julia.')&&d!=j("Specific.Score")){
    packs.set(recordTag(d),d)
    for(const f of fs)getters.set(recordTag(d,f.key),f.key)
}
export class Stop extends Error {}
export function stop(reason:string):never {throw new Stop(reason)}
type Types=Map<string,T>
export type Term={key:string,t:T,params:T[],args:Term[],body?:(arg:Term)=>Term, recur?:(args:Term[])=>Term,slot?:number,template?:Term,unroll?:number}
export function atom(key:string,t:T,params:T[]=[]):Term{return {key,t,params,args:[]}}
export function app(f:Term,...xs:Term[]):Term{
    if(xs.length==0)return f
    if(f.body)return app(f.body(xs[0]),...xs.slice(1))
    return {...f,t:after(f.t,xs.length),args:[...f.args,...xs]}
}
function close(n:Node,env:Term[],m:Types):Term{
    const k=n.label
    if(k.startsWith("#"))return env[env.length-1-Number(k.slice(1))]
    if(k=="app")return app(close(n.kids[0],env,m),close(n.kids[1],env,m))
    const x=atom(k,subst(n.t,m),n.params.map(a=>subst(a,m)))
    if(k=="lam")x.body=a=>close(n.kids[0],[...env,a],m)
    return x
}
const defs=new Map<string,Node>()
export function open(k:string,ps:T[]=[],args:Term[]=[]){
    if(!defs.has(k))defs.set(k,compile(k))
    const m=ps.length?new Map(signature(k).tvars.map((p,i)=>[p,ps[i]])):new Map<string,T>()
    return app(close(defs.get(k)!,[],m),...args)
}
export function parts(t:T){
    const ts:T[]=[]
    while(t[0]=="→"){ts.push(t[1]);t=t[2]}
    return {ts,out:t}
}
export const short=(k:string)=>k.slice(7,-1)
export const printable=(t:T)=>show(t).replaceAll('"julia.',"").replaceAll('"',"")
export const simple=(t:T):string=>t==nat?"N":t==unit?"Unit":t==bool?"Bool":head(t)=="×"?"Pair_"+arr(t).slice(1).map(simple).join("_"):
    base(head(t))+arr(t).slice(1).map(a=>"_"+simple(a)).join("")
// Abstract the free variables of a first-order lambda. The contract and
// the executable body use the same template with different substitutions.
// Proofs refer to lifted names. Adding a branch must not renumber all
// later closures. Reject a collision before interning distinct bodies.
const templates=new Map<string,string>()
export function capture(t:T,b:Term,v:Term):Term {
    const args:Term[]=[]
    function walk(x:Term):Term{
        if(x===v)return atom("$parameter",x.t)
        if(x.key.startsWith("$")){
            if(!args.includes(x))args.push(x)
            return atom("$capture"+args.indexOf(x),x.t)
        }
        if(x.body||x.recur||!(getters.has(x.key)||packs.has(x.key)||builtins.has(x.key)||x.key.startsWith("S.lit ")||
            x.key.startsWith('"julia.')&&!x.key.includes(".@")||['S.pair','S.fst','S.snd','"std.Bool.not"','"std.Bool.◌||◌"','"std.Bool.◌&&◌"'].includes(x.key)))stop("open function at "+x.key)
        return {...x,args:x.args.map(walk)}
    }
    const template=walk(b)
    const shape=JSON.stringify([t,template])
    const id="lambda_"+Bun.hash.wyhash(shape,0n).toString(16)
    if(templates.has(id)&&templates.get(id)!=shape)throw Error("Duplicate closure name "+id)
    templates.set(id,shape)
    return {...atom(j("Lift."+id),t),args,template}
}
function fill(x:Term,vs:Term[],v:Term):Term{
    if(x.key=="$parameter")return v
    if(x.key.startsWith("$capture"))return vs[+x.key.slice(8)]
    return {...x,args:x.args.map(a=>fill(a,vs,v))}
}
export function make(k:string,ps:T[]=[],staticArgs=new Map<number,Term>()){
    const owner=getters.get(k)=="sub"?judge:ask
    const f=getters.has(k)?records.get(owner)!.find(f=>f.key==getters.get(k)):null
    const s=f?{tvars:[] as string[],type:fn([owner],ty(f.ty))}:signature(k),m=new Map(s.tvars.map((p,i)=>[p,ps[i]]))
    const {ts,out}=parts(subst(s.type,m))
    const act=head(out)==effect
    const inputs:Term[]=[]
    const args=ts.map((t,i)=>{
        const a=staticArgs.get(i)
        if(!a){
            const v=atom("$a"+i,t)
            inputs.push(v)
            return v
        }
        const vs=a.args.map((x,j)=>atom("$env"+i+"_"+j,x.t))
        inputs.push(...vs)
        if(a.template)return {...a,args:vs,body:(v:Term)=>fill(a.template!,vs,v)}
        if(a.slot!=null){
            const invoke=(v:Term)=>{
                const actual=vs.slice()
                actual.splice(a.slot!,0,v)
                return {...atom(a.key,a.t[2],a.params),args:actual}
            }
            return {...a,args:vs,body:invoke}
        }
        return {...a,args:vs}
    })
    const suffix=ps.map(t=>"_"+simple(t)).join("")+[...staticArgs.values()].map(a=>
        a.key.startsWith("X.literal ")?"_str_"+ident(JSON.parse(a.key.slice(10))):
        "_"+ident(tail(builtins.get(a.key)??a.key))+(a.slot==null?"":"_at"+a.slot)).join("")
    const id=f?tail(owner)+"_"+f.key:ident(short(k).replaceAll(".","_"))+suffix
    const result:T=act?["×",[got,out[1]],state]:out
    if(act)inputs.push(atom("$me",ref),atom("$s",state))
    return {k,ps,args,inputs,result,id,act,staticArgs}
}
export type Job=ReturnType<typeof make>
export const argName=(x:Term)=>x.key.slice(1)
export function specification(job:Job){
    const {k,args,ps,act}=job
    const arg=(x:Term):string=>{
        if(x.key.startsWith("$"))return argName(x)
        if(x.key.startsWith("X.literal "))return x.key.slice(10)
        if(x.template)return "(λ v. "+arg(x.body!(atom("$v",x.t[1])))+")"
        if(x.key=="S.trueB")return "true"
        if(x.key=="S.falseB")return "false"
        if(x.key=="S.nothing")return "None"
        if(x.key=="S.nil")return "[]"
        if(x.key.startsWith("S.lit "))return x.key.slice(6)
        if(x.key=="S.just")return x.args.length?"(Some "+arg(x.args[0])+")":"Some"
        if(x.key=="S.pair")return "("+x.args.map(arg).join(", ")+")"
        if(x.key=="S.fst"||x.key=="S.snd")return "("+arg(x.args[0])+")"+(x.key=="S.fst"?".0":".1")
        if(x.key=="S.cons")return "("+arg(x.args[0])+" ∷ "+arg(x.args[1])+")"
        if(x.key=='"std.Bool.not"')return "(not "+arg(x.args[0])+")"
        if(x.key=='"std.Bool.◌||◌"'||x.key=='"std.Bool.◌&&◌"')return "("+arg(x.args[0])+" "+tail(x.key).slice(1,-1)+" "+arg(x.args[1])+")"
        if(getters.has(x.key))return "("+arg(x.args[0])+"."+getters.get(x.key)+" "+x.args.slice(1).map(arg).join(" ")+")"
        if(packs.has(x.key)){
            const fs=records.get(packs.get(x.key)!)!
            return "(record { "+fs.map((f,i)=>f.key+" = "+arg(x.args[i])).join("; ")+" })"
        }
        if(x.slot!=null){
            const args=x.args.map(arg)
            args.splice(x.slot,0,"v")
            return "(λ v. "+name(x.key)+" "+args.join(" ")+")"
        }
        if(x.args.length)return "("+[name(builtins.get(x.key)??x.key),...x.args.map(arg)].join(" ")+")"
        if(builtins.has(x.key))return name(builtins.get(x.key)!)
        return name(x.key)
    }
    if(getters.has(k))return "a0."+getters.get(k)+" "+args.slice(1).map(arg).join(" ")
    const s=signature(k)
    const explicit=ps.map((p,i)=>"{"+s.tvars[i]+" = "+type(p)+"}")
    const call=[name(k),...explicit,...args.map(arg)].join(" ")
    return act?name(perform)+" me ("+call+") s":call
}
