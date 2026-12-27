// A worker receives owned words or shared trees. The return is optional.
// A missing branch returns None to the outermost caller of this move.
import {T, arr, head, show, j, un, tail, nat, list, bool, option, unit, generic, data, records, ctors, fn, raw} from "../../same-state/gen/core"
import {name, type, signature, ty, after} from "../../same-state/gen/types"
import {fields, fold, intro, recordTag} from "../../same-state/gen/alphabet"
import {base, rt, ident, judge, effect, ask, plain, variant, field} from "./data"
import {mutual} from "./mutual"
import {select,opType,operations,unary} from "./operation"
import {literal} from "./words"
import {state, got, ref, val, perform, builtins, folds, getters, packs, Stop, stop, Term, atom, app, open, parts, short, capture,
    printable, simple, make, Job, argName, specification} from "./terms"

type Cont=(x:string)=>string
type Entry={me:Term,s:Term}
type Next=(j:Job)=>string
export const indent=(x:string)=>x.replace(/^./gm,s=>"    "+s)
const ops:Record<string,string>={
    '"native.Bool.eqb"':"==", '"native.Bool.leb"':"<=", '"native.Bool.ltb"':"<",
    '"std.Bool.beq"':"==", '"std.Bool.◌&&◌"':"&", '"std.Bool.◌||◌"':"|",
}
const at=(d:string,f:string)=>recordTag(d,f)
const project=(x:Term,i:number,t:T):Term=>({...atom(i?"S.snd":"S.fst",t),args:[x]})
const clone=(a:string,t:T)=>plain(t)?a:a+".clone()"
const copy=(a:string,t:T)=>plain(t)?"*"+a:a+".clone()"
const pack=(t:T,a:string)=>plain(t)?a:"Rc::new("+a+")"
const tagged=(t:T,v:string)=>head(t)==option?v:base(head(t))+"::"+v
const call=(k:string,args:Term[],params:T[]=[]):Term=>{
    const job=make(k,params)
    return {...atom(k,job.act?[effect,job.result[1][1]]:job.result,params),args}
}
const text=(s:string)=>s.replaceAll("*/","* /").replaceAll("\n"," ").slice(0,95)

export class Lower {
    ids=0
    rec=false
    uses=new Set<string>()
    missed=new Set<string>()
    cache=new Map<Term,string>()
    branches=0
    constructor(readonly job:Job,readonly next:Next,readonly allow:(k:string,c:string)=>boolean){}
    fresh(){return "v"+this.ids++}
    branch(f:()=>string){
        const restore=this.cache
        this.cache=new Map(restore)
        try{return f()}catch(e){
            if(!(e instanceof Stop))throw e
            this.missed.add(e.message)
            return "return None; // "+text(e.message)
        }finally{this.cache=restore}
    }
    values(xs:Term[],k:(a:string[])=>string):string{
        function go(self:Lower,a:string[]):string {
            return a.length==xs.length?k(a):self.value(xs[a.length],v=>go(self,[...a,v]))
        }
        return go(this,[])
    }
    value(x:Term,k:Cont):string{
        if(this.cache.has(x))return k(this.cache.get(x)!)
        if(x.key.startsWith("$"))return k(argName(x))
        if(x.key.startsWith("S.lit ")){
            const n=x.key.slice(6)
            if(BigInt(n)>0xffffffffffffffffn)stop("large natural")
            return k(n+"u64")
        }
        return this.emit(x,undefined,v=>{
            const id=this.fresh()
            this.cache.set(x,id)
            return "let "+id+": "+rt(x.t)+" = "+v+";\n"+k(id)
        })
    }
    // Arguments of a fold after the scrutinized variable are the arguments
    // of its induction hypothesis. The preceding parameters stay fixed.
    ih(t:T,x:Term,subject:Term,trail:Term[],folded:Term):Term{
        return {...atom("IH",t),recur:rest=>{
            const args=this.job.args.slice()
            const i=args.indexOf(subject)
            if(i<0||this.job.k==j("TypeRows.names_own")&&i==1||trail.length!=rest.length||trail.some(y=>!args.includes(y))||
                !this.job.act&&show(folded.t)!=show(this.job.result)){
                // Inline short inner eliminations. An unknown tail still
                // refuses, even when the outer recursion has fuel left.
                const n=folded.unroll??0
                if(this.job.k==j("TypeRows.names_own")?n>=2:n>=(["Choice.straight","Choice.topmost","Choice.is_noted"].map(j).includes(this.job.k)?2:1)||!this.job.k.startsWith('"julia.Choice.'))stop("local recursion")
                return {...folded,unroll:n+1,args:[...folded.args.slice(0,-trail.length-1),x,...rest]}
            }
            args[i]=x
            trail.forEach((y,i)=>args[this.job.args.indexOf(y)]=rest[i])
            return call(this.job.k,args,this.job.ps)
        }}
    }
    cases(x:Term,d:string,entry:Entry|undefined,k:Cont):string{
        const cs=data.get(d)!, a=x.args, subject=a[cs.length], trail=a.slice(cs.length+1)
        const p=generic.has(d)?subject.t[1]:"A"
        const arm=(i:number,vs:Term[])=>{
            const c=cs[i], f=fields(c,p,fn(trail.map(y=>y.t),x.t))
            const args=f.vs.map((n,q)=>{
                const v=vs[+n.slice(1)]
                return n.startsWith("h")?this.ih(f.ts[q],v,subject,trail,x):v
            })
            return this.emit(app(a[i],...args,...trail),entry,k)
        }
        // Unfold one layer of a literal-bounded search. Read the test
        // and result constructor from the fold. Refuse the recursive arm.
        if(subject.key==j("Choice.new_name")&&subject.args[0].key.startsWith("S.lit ")){
            const tree=open(subject.key,subject.params,subject.args)
            const [z,s,n,...xs]=tree.args
            if(tree.key!="S.foldNat"||n!=subject.args[0])stop("not a literal fold")
            const count=BigInt(n.key.slice(6))
            const again=atom("again",after(s.t,1)[1])
            const step=count==0n?app(z,...xs):app(s,atom("S.lit "+(count-1n),nat),again,...xs)
            if(step.key!='"std.Bool.cond"'||step.args[1].key!="again")stop("not a guarded search")
            const done=step.args[2],index=cs.findIndex(c=>c.key==builtins.get(done.key))
            if(index<0)stop("computed result")
            return this.value(step.args[0],test=>"if "+test+" { return None; }\n"+arm(index,done.args))
        }
        const reduced=select(subject)??subject
        if(d==nat&&subject.key.startsWith("S.lit ")){
            const n=BigInt(subject.key.slice(6))
            return n==0n?arm(0,[]):arm(1,[atom("S.lit "+(n-1n),nat)])
        }
        const known=builtins.get(reduced.key)
        if(known&&ctors.get(known)?.owner==d)return arm(cs.findIndex(c=>c.key==known),reduced.args)
        return this.value(subject,s=>{
            if(d==nat||d==bool){
                const id=this.fresh()
                const pred=d==nat?s+" == 0":"!"+s
                const b0=this.branch(()=>arm(0,[]))
                const b1=this.branch(()=>d==nat?"let "+id+" = "+s+" - 1;\n"+arm(1,[atom("$"+id,nat)]):arm(1,[]))
                return "if "+pred+" {\n"+indent(b0)+"\n} else {\n"+indent(b1)+"\n}"
            }
            const arms:string[]=[]
            for(const [i,c] of cs.entries()){
                if(!this.allow(this.job.k,c.key))continue
                if(this.job.id=="Choice_below_by_every"&&!["named","every","bottom","only","type","var","union"].includes(tail(c.key)))continue
                // Only the one-index form is enabled at this frontier.
                if(this.job.k==j("TypeRows.fieldtype_row")&&d==list&&subject!=this.job.args[2]&&variant(c.key)=="Cons")continue
                const ts=fields(c,p).raw
                const names=ts.map(()=>this.fresh()), vs=ts.map(t=>atom("$"+this.fresh(),t))
                // Split expensive branches into a worker with the matched
                // constructor in its contract, to keep proof contexts small.
                const pos=this.job.args.indexOf(subject)
                const split=pos>=0&&((c.key==j("State.every")&&this.job.k==j("Written.written_ty"))||
                    (d==opType&&[j("Intrinsics.intrinsic"),j("Calls.run_intrinsic")].includes(this.job.k))||
                    (pos==0&&this.job.k==j("Memory.egal"))||
                    (pos==1&&["Memory_egal_bits","Memory_egal_ref"].includes(this.job.id))||
                    (pos==0&&d==j("Names.Builtin")&&this.job.k==j("Calls.builtin"))||
                    (pos==0&&d==j("Names.Foreign")&&[j("Calls.foreign"),j("Outside.outside")].includes(this.job.k))||
                    (pos==4&&this.job.k==j("Choice.below_by"))||
                    (pos==4&&this.job.k==j("TypeRows.fieldtype_in"))||
                    (pos==4&&this.job.k==j("TypeRows.can_be_made"))||
                    (pos==2&&this.job.k==j("TypeRows.within_all")&&c.key==j("State.every"))||
                    (pos==3&&this.job.id=="Choice_below_by_every")||
                    (pos==1&&c.key==j("State.struct")&&this.job.k==j("TypeRows.fieldtype_row")))
                const body=this.branch(()=>{
                    if(!split)return arm(i,vs)
                    const args=this.job.args.slice()
                    args[pos]={...atom(intro(c.key),d),args:vs}
                    return this.worker(call(this.job.k,args,this.job.ps),entry,k,[...this.job.staticArgs.keys(),pos])
                })
                if(body.startsWith("return None;"))continue
                const binds=vs.map((v,i)=>"let "+argName(v)+" = "+copy(names[i],v.t)+";\n").join("")
                const pat=tagged(subject.t,variant(c.key))+(names.length?"("+names.join(", ")+")":"")
                arms.push(pat+" => {\n"+indent(binds+body)+"\n}")
            }
            if(arms.length==0)stop("no "+tail(d)+" case")
            if(arms.length<cs.length)arms.push("_ => return None,")
            return "match "+s+".as_ref() {\n"+indent(arms.join("\n"))+"\n}"
        })
    }
    worker(x:Term,entry:Entry|undefined,k:Cont,freeze:number[]=[]):string{
        const staticArgs=new Map<number,Term>(freeze.map(i=>[i,x.args[i]]))
        for(const [i,a] of x.args.entries())if([j("Rows.type_error"),j("Fields.field_of")].includes(x.key)&&a.key.startsWith("X.literal "))staticArgs.set(i,a)
        for(const [i,a] of x.args.entries())if(a.t[0]=="→"){
            if(a.template){staticArgs.set(i,a);continue}
            if(a.key.includes(".@"))stop("local function argument")
            if(a.body){
                const v=atom("$eta",a.t[1])
                const r=app(a,v), b=r.recur?r.recur(r.args):r
                if(b.args.length==1&&b.args[0]==v&&builtins.has(b.key)){
                    staticArgs.set(i,atom(b.key,a.t))
                    continue
                }
                const slot=b.args.indexOf(v)
                if(slot>=0&&b.key.startsWith('"julia.')&&!b.key.includes(".@")&&b.args.every(y=>y.key.startsWith("$"))&&b.args.lastIndexOf(v)==slot){
                    staticArgs.set(i,{...atom(b.key,a.t,b.params),slot,args:b.args.filter(y=>y!=v)})
                    continue
                }
                staticArgs.set(i,capture(a.t,b,v))
                continue
            }
            if(a.body||a.recur||!a.key.startsWith('"julia.')&&!builtins.has(a.key))stop("open function in "+short(x.key))
            staticArgs.set(i,a)
        }
        const job=make(x.key,x.params,staticArgs)
        let id=job.id
        if(id!=this.job.id)id=this.next(job)
        const args=x.args.flatMap((a,i)=>staticArgs.has(i)?staticArgs.get(i)!.args:[a])
        if(entry)args.push(entry.me,entry.s)
        if(job.act!=!!entry||args.length!=job.inputs.length)stop("arity "+job.id)
        return this.values(args,vs=>{
            const depth="depth - 1"
            this.rec=true
            const params=[depth,...vs.map((v,i)=>clone(v,args[i].t))]
            this.uses.add(id)
            return k(id+"("+params.join(", ")+")?")
        })
    }
    emit(x:Term,e:Entry|undefined,k:Cont):string{
        if(++this.branches>12000)stop("large decision tree")
        const {key:b,args:a,t}=x
        if(x.recur)return this.emit(x.recur(a),e,k)
        // The byte reader implements contiguous reads only. The compound
        // and write paths still need proofs about shifts and slicing.
        if(b==j("Bytes.shifted")&&this.job.id=="Memory_gather_members")stop("compound read")
        if(b==j("Bytes.cut")&&this.job.id.startsWith("Memory_scatter"))stop("compound write")
        if(b==j("Outside.outside")&&!["Calls_foreign_jl_fs_write","Calls_foreign_jl_symbol_n"].includes(this.job.id))stop("foreign fallback")
        if(this.job.id=="Outside_outside_jl_fs_write"&&b==j("Runtime.runtime"))stop("write arguments")
        if(b==j("Intrinsics.two_values")&&builtins.has(a[0].key)&&!operations.includes(tail(builtins.get(a[0].key)!)))stop("not a binary selector")
        if(b==j("Intrinsics.one_value")&&builtins.has(a[0].key)&&!unary.includes(tail(builtins.get(a[0].key)!)))stop("not a unary selector")
        if(b==j("Bits.fits_quotient")||b==j("Bits.fits_checked"))return this.emit(open(b,x.params,a),e,k)
        if(b.startsWith("digits::"))return this.values(a,vs=>k(b+"("+vs.join(", ")+")?"))
        if(b=='"text.TextBytes.bytes"'&&/^(Code_|Calls_foreign|Fields_scope_index|Fields_datatype_field|Fields_type_field|TypeRows_subtype_row|TypeRows_THE|Tasks_|Rows_type_error)/.test(this.job.id))return k(literal(a[0]))
        if(b.startsWith("$")||b.startsWith("S.lit "))return this.value(x,v=>k(clone(v,t)))
        if(b=='"std.Bool.cond"')return this.value(a[0],v=>{
            const first=this.branch(()=>this.emit(a[1],e,k)), second=this.branch(()=>this.emit(a[2],e,k))
            return "if "+v+" {\n"+indent(first)+"\n} else {\n"+indent(second)+"\n}"
        })
        if(folds.has(b))return this.cases(x,folds.get(b)!,e,k)
        if(b==j("Rows.type_error")){
            if(this.job.k==j("TypeRows.subtype_row"))return this.emit(open(b,x.params,a),e,k)
            if(!this.job.id.startsWith("TypeRows_")||a[0].key!='X.literal "fieldtype"')stop("type error text")
            if(this.job.k==j("TypeRows.fieldtype_row")&&this.job.args[1].key.startsWith("$"))stop("fieldtype argument")
        }
        if(b==perform)return this.emit(a[1],{me:a[0],s:a[2]},k)
        if(b.startsWith('"julia.')&&t==nat&&!a.length&&raw.get(b)?.startsWith("\\nat "))return this.emit(open(b),e,k)
        if(b=="X.tabulateList"||b=="X.tabulateTy"||b.includes(".@")&&raw.get(b)?.includes(".rec_below"))return this.emit(mutual(this.job,x),e,k)
        if(b.includes(".@where.")||b==j("Choice.and_then")&&[j("Choice.both_ways"),j("Choice.closing"),j("Choice.in_bounds"),j("Choice.below_bound")].includes(this.job.k))return this.emit(open(b,x.params,a),e,k)
        if(this.job.id=="Choice_below_by_type"&&b==j("Choice.below_every"))stop("type binder")
        if(b==j("Choice.ask"))return this.values(a,([n,d])=>k("Rc::new(JChoice_Ask { patience: "+n+", defs: "+d+".clone() })"))
        if(getters.has(b)&&a[0].t==judge){
            if(getters.get(b)=="sub"&&b!=this.job.k)return this.worker(x,e,k)
            const f=open(j("Choice.ours")).args[records.get(judge)!.findIndex(f=>f.key==getters.get(b))]
            return this.value(a[0],v=>"if "+v+".version != 0 { return None; }\n"+this.emit(app(f,...a.slice(1)),e,k))
        }
        if(getters.has(b)&&a[0].t==ask){
            if(this.job.k!=b)return this.worker(x,e,k)
            // The closure is exactly ask n D. Select its function field
            // in the core, passing the original environment at run time.
            const slot=records.get(ask)!.findIndex(f=>f.key==getters.get(b))
            return this.value(a[0],v=>{
                const n=atom("$limit",nat), d=atom("$table",j("State.Defs"))
                const f=open(j("Choice.ask"),[],[n,d])
                if(f.key!="S.foldNat")stop("non-structural closure")
                const p=this.fresh(),prev=atom("$"+p,nat)
                const rec={...atom("smaller",fn([d.t],ask)),recur:(args:Term[])=>call(j("Choice.ask"),[prev,...args])}
                const record=app(f.args[1],prev,rec,d)
                if(packs.get(record.key)!=ask)stop("unknown closure")
                return "let JChoice_Ask { patience, defs } = "+v+".as_ref();\nlet limit = *patience;\nlet table = defs.clone();\nif limit == 0 { return None; }\nlet "+p+" = limit - 1;\n"+
                    this.emit(app(record.args[slot],...a.slice(1)),e,k)
            })
        }
        if([j("Fields.is"),j("Orders.one_order"),j("Globals.named_in"),j("Globals.of_binding"),j("Code.is"),j("Specific.decide"),j("Intrinsics.changed"),j("TypeRows.need_type"),j("Lists.if_some"),j("Lists.then_some"),j("Rows.with_count"),j("Calls.well_typed"),j("Calls.value"),j("Verbs.◌>>◌"),j("Verbs.change")].includes(b))
            return this.emit(open(b,x.params,a),e,k)
        if(e)return this.action(x,e,k)
        if(b=="X.tuple0")return k("()")
        // A false left argument alone settles a conjunction.
        if(this.job.k==j("TypeRows.applied_later")&&b=='"std.Bool.◌&&◌"')
            return this.value(a[0],v=>"if "+v+" { return None; }\n"+k("false"))
        if(this.job.k==j("TypeRows.is_whole")&&b=='"std.Bool.◌&&◌"')
            return this.value(a[0],v=>"if "+v+" { return None; }\n"+k("false"))
        if(this.job.k==j("TypeRows.comes_before")&&b=='"std.Bool.◌&&◌"')return this.value(a[0],v=>"if "+v+" { return None; }\n"+k("false"))
        if(this.job.k==j("Layout.lay")&&b=='"std.Bool.◌&&◌"')
            return this.value(a[0],v=>"if "+v+" {\n"+indent(this.branch(()=>this.emit(a[1],e,k)))+"\n} else {\n"+indent(k("false"))+"\n}")
        if(b=="S.modN"&&a[1].key=="S.powN"&&a[1].args[0].key=="S.lit 2")
            return this.values([a[0],a[1].args[1]],([x,n])=>k("digits::trunc_int("+n+", 64, "+x+")?"))
        if(b=="S.trueB"||b=="S.falseB")return k(b=="S.trueB"?"true":"false")
        if(b in ops)return this.values(a,([l,r])=>k("("+l+" "+ops[b]+" "+r+")"))
        if(b=='"std.Bool.not"')return this.value(a[0],v=>k("!"+v))
        if(b=="S.succ"||b=="S.addN"||b=="S.mulN")return this.values(a,([l,r])=>
            k(l+(b=="S.mulN"?".checked_mul(":".checked_add(")+(r??"1")+")?"))
        if(this.job.k==j("Intrinsics.on_two")||this.job.k==j("Outside.outside")||this.job.k==j("Bytes.shifted")||this.job.k==j("Bytes.cut")){
            const power=b=="S.subN"&&a[1].key=="S.lit 1"?a[0]:x
            if(power.key=="S.powN"&&power.args[0].key=="S.lit 2")
                return this.value(power.args[1],v=>k("digits::power_minus_"+(power==x?"0":"1")+"("+v+")?"))
        }
        if(b=="S.subN")return this.values(a,([l,r])=>k(l+".saturating_sub("+r+")"))
        if(b=="S.maxN"||b=="S.minN")return this.values(a,([l,r])=>k(l+(b=="S.maxN"?".max(":".min(")+r+")"))
        if(b=="S.powN"&&a.every(q=>q.key.startsWith("S.lit "))){
            const [base,n]=a.map(q=>BigInt(q.key.slice(6)))
            if(n<=64n&&base**n<=0xffffffffffffffffn)return k(String(base**n)+"u64")
        }
        if(b=="S.divN"||b=="S.modN")return this.values(a,([l,r])=>
            "if "+r+" == 0 { return None; }\n"+k(l+(b=="S.divN"?" / ":" % ")+r))
        if(b==j("Choice.ours"))return k("Rc::new(JRows_Judge { version: 0 })")
        if(builtins.has(b)){
            const c=ctors.get(builtins.get(b)!)!
            return this.values(a,vs=>{
                const args=vs.map((v,i)=>clone(v,a[i].t))
                return k(pack(t,tagged(t,variant(c.key))+(args.length?"("+args.join(", ")+")":"")))
            })
        }
        if(b=="S.pair"||/^X\.tuple\d+$/.test(b))return this.values(a,vs=>
            k(pack(t,"("+vs.map((v,i)=>clone(v,a[i].t)).join(", ")+")")))
        if(b=="S.fst"||b=="S.snd"||b.startsWith("X.field")){
            const i=b=="S.fst"?0:b=="S.snd"?1:+b.split("_")[1]
            return this.value(a[0],v=>k(clone(v+"."+i,t)))
        }
        if(getters.has(b)&&a.length==1)return this.value(a[0],v=>k(clone(v+"."+field(getters.get(b)!),t)))
        if(packs.has(b)){
            const fs=records.get(packs.get(b)!)!
            return this.values(a,vs=>k(pack(t,base(head(t))+" {\n"+indent(vs.map((v,i)=>
                field(fs[i].key)+": "+clone(v,a[i].t)+",").join("\n"))+"\n}")))
        }
        if(b.startsWith('"julia.'))return this.worker(x,e,k)
        stop(b)
    }
    action(x:Term,e:Entry,k:Cont):string{
        const {key:b,args:a,t}=x
        const c=builtins.get(b)
        if(c&&ctors.get(c)?.owner==effect){
            // Reduce a known Do constructor against the corresponding
            // clause of perform. A continuation is another perform call.
            const p=open(perform,[t[1]],[e.me,x,e.s])
            const i=data.get(effect)!.findIndex(u=>u.key==c)
            if(folds.get(p.key)!=effect||p.args.at(-2)!=x)stop("unexpected perform eliminator")
            const f=fields(ctors.get(c)!,t[1],p.args[i].t)
            const args=f.vs.map((n,q)=>{
                const v=a[+n.slice(1)]
                if(n.startsWith("v"))return v
                const {ts}=parts(v.t)
                return {...atom("continuation",fn([...ts,state],p.t)),recur:(args:Term[])=>{
                    return call(perform,[e.me,app(v,...args.slice(0,-1)),args.at(-1)!],[t[1]])
                }}
            })
            return this.emit(app(p.args[i],...args,e.s),undefined,k)
        }
        // The handler sees the result (including exceptions) and the new state.
        if(b==j("Verbs.on_end")){
            const result=call(perform,[e.me,a[0],e.s],[a[0].t[1]])
            return this.value(result,v=>this.emit(app(a[1],project(result,0,result.t[1])),
                {me:e.me,s:project(result,1,state)},k))
        }
        if(b==j("Verbs.◌>>=◌")){
            if(a[0].key==j("Verbs.definitions"))return this.emit(app(a[1],app(atom(at(state,"defs"),fn([state],j("State.Defs"))),e.s)),e,k)
            if(builtins.get(a[0].key)==j("Verbs.give"))return this.emit(app(a[1],a[0].args[0]),e,k)
            const m=a[0], t=m.t[1]
            const result=call(perform,[e.me,m,e.s],[t])
            return this.value(result,v=>{
                const id=this.fresh(), s=this.fresh()
                const body=this.branch(()=>this.emit(app(a[1],atom("$"+id,t)),{me:e.me,s:atom("$"+s,state)},k))
                const pass=[j("TypeRows.fieldtype_row"),j("Calls.builtin"),j("Calls.run_intrinsic")].includes(this.job.k)
                const other=pass?["threw","stopped"].map(tag=>
                    "JVerbs_Got::V_"+tag+"(x) => return Some(Rc::new((Rc::new(JVerbs_Got::V_"+tag+"(x.clone())), "+s+"))),").join("\n"):"_ => return None,"
                return "let "+s+" = "+v+".1.clone();\nmatch "+v+".0.as_ref() {\n"+
                    indent("JVerbs_Got::V_got(item) => {\n"+indent("let "+id+" = "+copy("item",t)+";\n"+body)+"\n}\n"+other)+"\n}"
            })
        }
        if(b.startsWith('"julia.'))return this.worker(x,e,k)
        stop("action "+b)
    }
    write(){
        const job=this.job, args=["depth: u64",...job.inputs.map(x=>argName(x)+": "+rt(x.t))]
        const sig="pub fn "+job.id+"("+args.join(", ")+") -> Option<"+rt(job.result)+">"
        const contract="    ensures { elim result [ None ↦ Unit {0} | Some z ↦ z ≡ "+specification(job)+" ] }"
        const e=job.act?{me:job.inputs.at(-2)!,s:job.inputs.at(-1)!}:undefined
        const write=(args:Term[])=>this.branch(()=>{
            const x=getters.has(job.k)?call(job.k,args):open(job.k,job.ps,args)
            return this.emit(x,e,v=>"return Some("+v+");")
        })
        let code:string
        if([j("Intrinsics.is_shift"),j("Intrinsics.on_two"),j("Intrinsics.on_one")].includes(job.k)){
            const i=job.args.findIndex(x=>x.t==opType)
            const arms=(job.k==j("Intrinsics.on_one")?unary:operations).map(n=>{
                const op=j("Names."+n),args=job.args.slice()
                args[i]=atom(intro(op),opType)
                return tagged(opType,variant(op))+" => {\n"+indent(write(args))+"\n}"
            })
            code="match "+argName(job.args[i])+".as_ref() {\n"+indent(arms.join("\n")+"\n_ => return None,")+"\n}"
        }else code=write(job.args)
        if(["Choice_below_each","Choice_below_by_every_var","TypeRows_can_be_made_named","TypeRows_within_all_every","TypeRows_fieldtype_in_named","Choice_below_open","Choice_below_arms","Choice_below_every","Choice_below_by_every"].includes(job.id))
            code=code.replace(/return Some\((\w+\(depth - 1, [^\n]+\))\?\);/g,"return $1;")
        const guard=this.rec?"if depth == 0 { return None; }\n":""
        return [sig,contract,"{",indent(guard+code),"}"].join("\n")
    }
}
