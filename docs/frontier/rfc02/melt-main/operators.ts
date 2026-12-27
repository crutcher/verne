// The generator follows the one-evaluator rules for field spines and
// curried proofs. Every code expression here carries its own Eval proof.
import type {T, Ctor} from "../one-evaluator/gen/core"
import {args, arrow, group, hide, ids, type Model} from "./model"
export type Expr={c:string,p:string}
export type Arg=Expr & {t:T,value:string}
export type Scheme={key:string,ps:string[],actual:(t:T)=>T[]}
const nest=(n:number,f:string,x:string)=>("("+f+" ").repeat(n)+x+")".repeat(n)
export const lit=(n:number):Expr=>({c:"(C.lit "+n+")",p:"(litE refl)"})
export const last=(i:number,h:string):Expr=>({c:"(C.access "+i+")",p:nest(i,"behind","(pick "+h+")")})
export function turn(a:Expr,path:string) {
    for(const k of path)a={c:"(C.seq "+a.c+" C."+(k==="L"?"left":"right")+")",p:"(at"+k+" "+a.p+")"}
    return a
}
const pair=(a:Expr,b:Expr):Expr=>({c:"(C.fork "+a.c+" "+b.c+")",p:"(make "+a.p+" "+b.p+")"})
const spine=(xs:Expr[])=>xs.reduceRight((t,x)=>pair(x,t),lit(0))
const vars=(n:number)=>ids(n).map((_,i)=>last(n-1-i,"q"+i))
export const apps=(xs:string[])=>[...xs,"e",...ids(xs.length,"w"),...ids(xs.length,"q")].join(" ")
export const context=(n:number)=>ids(n,"w").reduce((x,v)=>"(pair "+x+" "+v+")","e")
export const extraImports=`from sample.TabulatePrim use testBit, testZeroE, testSucE, smaller, smallerE, now, nowE, nextE
from sample.Tabulate use ChildrenNat, ChildrenList, ChildrenValue, ChildrenValues, historyNat, historyList, historyValue, historyValues
`
export function rules(m:Model) {
    const {tc,core,types}=m
    const {nat,list}=core
    const {domain,after}=types
    function term(k:string,t:T,n:number,mean:string,e:Expr,ps:string[]=[],vs=ids(n)){
        const p=vs.reduceRight((a,x,i)=>"(lamE (λ "+x+" w"+i+" q"+i+". callE "+a+"))",e.p)
        return "abbrev pub "+k+" : {G"+args(ps)+" : Ty} → Term G "+tc(t)+"\n"+
          k+hide(["G",...ps])+" = record {\n  code = "+nest(n,"C.lam",e.c)+";\n  mean = λ g. "+mean+";\n  ok = λ g e h. "+p+" }\n"
    }
    function parameters(xs:string[],ts:T[]){
        return xs.map((x,i)=>"("+x+" : El "+tc(ts[i])+")").join(" ")+" (e"+args(ids(xs.length,"w"))+" : V) → "+
            xs.map((x,i)=>"Rep "+tc(ts[i])+" "+x+" w"+i+" → ").join("")
    }
    function app(f:Arg,x:Expr & {value:string}):Arg{
        return {t:after(f.t),value:"("+f.value+" "+x.value+")",c:"(C.applied "+f.c+" "+x.c+")",
            p:"(fastApp {A = "+tc(domain(f.t))+"} {B = "+tc(after(f.t))+"} {f = "+f.value+"} {a = "+x.value+"} "+f.p+" "+x.p+")"}
    }
    function field(a:Expr,d:string,i:number) {
        return d===nat?{c:"(smaller "+a.c+")",p:"(smallerE "+a.p+")"}:
            turn(a,d===list && i===1?"RR":"R".repeat(i+1)+"L")
    }
    function select(a:Expr,d:string,cs:string,i:number) {
        const s=d===nat?{c:"(testBit "+a.c+")",p:"("+(i?"testSucE":"testZeroE")+" "+a.p+")"}:turn(a,"L")
        return {c:"(test "+s.c+" (cases "+cs+"))",wrap:(p:string)=>"(testE "+s.p+" (armE "+cs+" "+i+" tt "+p+"))"}
    }
    return {term,parameters,app,field,select}
}
export const lens='"Rattle.facts.specs.Lemmas.Lens.Lens"'
export function operators(m:Model,used:Set<string>){
    const {core,alphabet,types,tc,family,number,pat,tupleSizes}=m
    const {fn,unit,nat,list,str,char,formals,records,data,head,arr,familyType}=core
    const {stem,intro,tuple,recordTag,fold}=alphabet
    const {ty,name,after}=types
    const {term,parameters,app,field,select}=rules(m)
    const schemes=new Map<string,Scheme>()
    const terms:string[]=[],folds:string[]=[]
    const inst=(t:T):T[]=>arr(t).slice(1)
    const proj=(t:T)=>inst(t[1])
    function add(k:string,key:string,ps:string[],actual:(t:T)=>T[],make:()=>string){
        if(!used.has(k) && k!==tuple(2))return
        if(schemes.has(k))throw Error("Duplicate "+k)
        schemes.set(k,{key,ps,actual})
        terms.push(make())
    }
    for(const n of tupleSizes){
        const ps=ids(n,"F"), xs=ids(n), t=["×",...ps], key="tuple"+n
        add(tuple(n),key,ps,t=>inst(after(t,n)),()=>term(key,fn(ps,t),n,"λ "+xs.join(" ")+". ("+xs.join(", ")+")",spine(vars(n)),ps))
        for(let i=0;i<n;i++){
            const key="field"+n+"_"+i
            add(tuple(n,i),key,ps,proj,()=>term(key,fn([t],ps[i]),1,"λ x. x."+i,turn({c:"C.right",p:"(rightE q0)"},"R".repeat(i)+"L"),ps))
        }
    }
    add("X.tuple0","tuple0",[],()=>[],()=>term("tuple0",unit,0,"tt",lit(0)))
    for(const [d,fs] of records){
        if(d===unit || d.startsWith('"sample.'))continue
        const n=fs.length,ps=formals(d),t=familyType(d,ps),ts=fs.map((x:any)=>ty(x.ty))
        const key="pack"+stem(d)
        if(d!==lens)add(recordTag(d),key,ps,t=>inst(after(t,n)),()=>term(key,fn(ts,t),n,alphabet.tab.get(key).rhs,spine(vars(n)),ps))
        for(const [i,f] of fs.entries()){
            const key="get"+stem(d)+"_"+f.key
            add(recordTag(d,f.key),key,ps,proj,()=>term(key,fn([t],ts[i]),1,"λ x. x."+f.key,turn({c:"C.right",p:"(rightE q0)"},"R".repeat(i)+"L"),ps))
        }
    }
    for(const [d,cs] of data){
        if([char,'"Prim.⊥"'].includes(d)||d.startsWith('"sample.'))continue
        const ps=formals(d)
        if(d!==nat && d!==str)for(const c of cs as Ctor[]){
            const key="make"+stem(c.key).replaceAll("[]","nil").replace("◌∷◌","cons")
            const n=c.fields.length,xs=vars(n)
            const mean=d===list?n?"λ x xs. x ∷ xs":"[]":name(c.key)
            const body=pair(lit(number(c)),d===list&&n?pair(xs[0],xs[1]):spine(xs))
            add(intro(c.key),key,ps,t=>inst(after(t,n)),()=>term(key,ty(c.ty),n,mean,body,ps))
        }
        const k=d===list?"D.foldList":d===nat?"D.foldNat":fold(d)
        if(used.has(k))eliminator(d,k,false)
        const mutual="mutual "+d
        if(used.has(mutual))eliminator(d,mutual,true)
    }
    // Even nonrecursive cases use the exact fix, access and split sequence
    // in backend.ts. Mutual folds share the branch array and self closure.
    function eliminator(d:string,k:string,mutual:boolean){
        const ds:string[]=alphabet.group(d),cs:Ctor[]=mutual?family(d):data.get(d)
        const n=cs.length+1,xs=ids(n),fs=xs.slice(0,-1),slow=d===list||d===nat
        const key=(mutual?"mutual":"fold")+stem(d),arms=key+"Arms"
        const ps:string[]=formals(d),rs=mutual?["R","T"]:["R"],params=ps.concat(rs)
        const result=(dd:string)=>mutual?rs[ds.indexOf(dd)]:dd===d?"R":unit
        const ret=(r:T)=>slow?["delayT",r]:r
        const source=(x:string)=>familyType(x,ps)
        const ts=cs.map(c=>{
            const fields=c.fields.map(ty)
            const args=fields.flatMap((v:T)=>ds.includes(head(v))?[v,ret(result(head(v)))]:[v])
            return fn(args,args.length?result(c.owner):ret(result(c.owner)))
        })
        schemes.set(k,{key,ps:params,actual:t=>{
            const tail=after(t,cs.length)
            if(!mutual)return [...inst(tail[1]),tail[2]]
            return ds.map(dd=>{
                const i=cs.findIndex(c=>c.owner===dd)
                const arity=cs[i].fields.reduce<number>((n,f)=>n+1+Number(ds.includes(head(f))),0)
                return after(after(t,i)[1],arity)
            })
        }})
        const sorts=mutual?ds:[d],nm=(dd:string)=>key+ds.indexOf(dd)
        const bodyMean=(dd:string)=>nm(dd)+"Mean"+args(params)
        const code=family(d).map(()=>"(C.lit 0)")
        const raw={c:"(C.seq C.right C.right)",p:"(second (rightE q"+(n-1)+"))"}
        const body="(C.fix "+select(raw,d,arms,0).c+")"
        const lines:string[]=[],sem:string[]=[],goals:string[]=[],branches:string[]=[]
        for(const [i,c] of cs.entries()){
            const vs=ids(c.fields.length,"v"),patArgs:string[]=[],values:string[]=[]
            const b=last(n-1-i,"q"+i)
            let a:Arg={c:"(C.seq C.right "+b.c+")",p:"(second "+b.p+")",value:xs[i],t:ts[i]}
            if(slow&&!vs.length)a={...a,c:"(now "+a.c+")",p:"(nowE "+a.p+")"}
            for(const [j,v] of vs.entries()){
                const f=field(raw,d,j),dd=head(c.fields[j]),rec=mutual?ds.includes(dd):dd===d
                patArgs.push(rec?"("+v+" → h"+j+")":v)
                values.push(v)
                a=app(a,{...f,value:v})
                if(!ds.includes(dd))continue
                values.push(rec?"h"+j:"tt")
                if(!rec){a=app(a,{...lit(0),value:"tt"});continue}
                const call=nm(dd)+"Proof"+args(params)+args(fs)+" "+v+" e"+args(ids(n-1,"w"))+" child"+args(ids(n-1,"q"))+" ok"
                const h={c:"(C.applied C.left "+f.c+")",p:"(nextE "+f.p+" (λ child ok. "+call+"))"}
                const ih=slow?{c:"(later "+h.c+")",p:"(laterE "+h.p+")"}:h
                a=app(a,{...ih,value:"("+bodyMean(dd)+args(fs)+" "+v+")"})
            }
            const tag=number(c)
            code[tag]=a.c
            const pattern=(ys:string[])=>pat(c,ys)
            branches.push(pattern(patArgs)+" ↦ "+xs[i]+args(values))
            lines.push(nm(c.owner)+"Proof"+args(params)+" "+apps([...fs,pattern(vs)])+" = fixE "+select(raw,d,arms,tag).wrap(a.p))
        }
        const mot=mutual?" as (λ _. El R) (λ _. El T)":""
        for(const dd of sorts){
            const t=fn([...ts,source(dd)],result(dd)),mean=bodyMean(dd)
            sem.push("abbrev "+nm(dd)+"Mean : "+arrow(params)+"El "+tc(t)+"\n"+mean+" = λ "+fs.join(" " )+" x. elim x"+mot+" [\n    "+branches.join("\n  | ")+"\n  ]")
            const sig="pub "+nm(dd)+"Proof : "+arrow(params)+parameters(xs,[...ts,source(dd)])+"Eval "+body+" "+context(n)+" (Rep "+result(dd)+" ("+mean+args(xs)+"))"
            goals.push([sig,...lines.filter(l=>l.startsWith(nm(dd)+"Proof"))].join("\n"))
        }
        const proof=mutual?"mutual\n  "+goals.join("\n").replaceAll("\n","\n  "):goals[0]
        folds.push(...sem,"abbrev "+arms+" : List Code\n"+arms+" = [ "+code.join(", ")+" ]",proof,
            term(key,fn([...ts,source(d)],result(d)),n,bodyMean(d),{c:body,p:"("+nm(d)+"Proof"+args(params)+" "+apps(xs)+")"},params))
    }
    m.save("Build",terms.join("\n"))
    m.save("Eliminate",folds.join("\n\n"),extraImports)
    return schemes
}
