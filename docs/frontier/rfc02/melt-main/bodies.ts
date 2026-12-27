// Quote in dependency order. A use of a global installs its closed
// instructions, but can immediately use the equation for its meaning.
import type {T} from "../one-evaluator/gen/core"
import type {Node} from "../one-evaluator/gen/quote"
import {args,arrow,group,ids,type Model} from "./model"
import {extraImports,lens,type Scheme} from "./operators"
import {read,write} from "./stage"

export function bodies(m:Model,terms:Map<string,Node>,schemes:Map<string,Scheme>){
    const {core,types,tc}=m
    const {un,tail,head,records,arr}=core
    const {signature,name,after}=types
    const opaque=new Set(Array.from(read("work/roots").matchAll(/^sealed ("[^"]+")/gm),a=>a[1]))
    const keys=new Map([...terms.keys()].map((k,i)=>[k,"q"+i]))
    const files=new Map<string,string>()
    const header=extraImports+`from terms.Term use mean, lam, app, link, hold, force
from sample.Tabulate use tabulateList, tabulateNat, tabulateValue
from std.List use ◌++◌
from std.Bool use ◌&&◌, ◌||◌
from RattleIntegers.Integer use ◌+ℤ◌, ◌-ℤ◌, ◌*ℤ◌, ◌/ℤ◌, ◌%ℤ◌
use sample.Instructions as I
use sample.Build as Bld
use sample.Eliminate as Elim
use sample.Patterns as Pat
use terms.Local as L
use terms.Memo as Memo
use ops as O
`
    const el=(p:string)=>" {"+p+" = El "+p+"}"
    function original(k:string,ps:string[]){
        const short=tail(k)
        if(short.includes("◌"))return "(λ a b. a "+short.replaceAll("◌","")+" b)"
        const parent=k.slice(0,k.lastIndexOf("."))+'"'
        if(records.has(parent))return "(λ x. x."+short+")"
        return group([name(k),...ps.map(el)])
    }
    function withTypes(k:string,ps:string[],ts:T[]) {
        if(ps.length!==ts.length || ts.some(x=>!x))throw Error("Arity of "+k)
        return ps.length?"("+k+ps.map((p,i)=>" {"+p+" = "+tc(ts[i])+"}").join("")+")":k
    }
    const bindings=new Set<string>()
    function show(n:Node,mark=false):string {
        const k=n.label,child=(i:number)=>show(n.kids[i])
        if(k.startsWith("#"))return "(L.variable "+ids(+k.slice(1)).reduce(x=>"(L.there "+x+")","L.here")+")"
        if(k.startsWith('"')){
            bindings.add(k)
            return "(link "+group([keys.get(k)!,...n.params.map(tc)])+")"
        }
        if(k==="app")return "(app {A = "+tc(n.kids[1].t)+"} "+child(0)+" "+child(1)+")"
        if(k==="lam")return "(lam "+(mark?"(Memo.mark "+child(0)+")":child(0))+")"
        if(k==="hold"||k==="force")return "("+k+" {A = "+tc(k==="hold"?n.kids[0].t:n.t)+"} "+child(0)+")"
        if(["choose","both","either"].includes(k))return "(I."+k+(k==="choose"?" {A = "+tc(n.t)+"}":"")+args(n.kids.map((_,i)=>child(i)))+")"
        if(k.startsWith("X.literal "))return "(I.literal "+JSON.stringify([...JSON.parse(k.slice(10))].reverse().join(""))+")"
        if(k.startsWith("X.listnum "))return "(I.listnum [ "+k.match(/\d+/g)!.reverse().join(", ")+" ])"
        if(k.startsWith("X.matrix"))return "Pat."+k.slice(2)
        if(k.startsWith("X.tabulate"))return withTypes(k.slice(2),k.endsWith("Nat")?["R"]:k.endsWith("List")?["A","R"]:["R","T"],arr(n.t[1][1]).slice(1))
        if(k==="X.foldChar")return withTypes("I.foldChar",["R"],[after(n.t,2)])
        const rule=schemes.get(k)
        if(rule){
            const mod=rule.key.startsWith("fold")||rule.key.startsWith("mutual")?"Elim.":"Bld."
            return withTypes(mod+rule.key,rule.ps,rule.actual(n.t))
        }
        if(k.startsWith("S.lit "))return "(I."+k.slice(2)+")"
        if(["S.succ","S.cmpN","S.logN"].includes(k))return "I."+k.slice(2)
        if(k.startsWith("S.")&&k.endsWith("N"))return "(I.binary O."+k.slice(2)+")"
        throw Error("No proof rule for "+k)
    }
    let lines:string[]=[],mod=0,weight=0
    const here=()=>"Chain"+mod
    function flush(){
        if(!lines.length)return
        const uses=new Map<string,string[]>()
        for(const k of bindings){
            const f=files.get(k)!
            if(f===here())continue
            if(!uses.has(f))uses.set(f,[])
            uses.get(f)!.push(keys.get(k)!)
        }
        m.save(here(),lines.join("\n"),header+[...uses].map(([f,ns])=>"from sample."+f+" use "+ns.join(", ")).join("\n"))
        bindings.clear()
        lines=[];weight=0;mod++
    }
    const manifest:string[]=[]
    for(const [k,n] of terms){
        const local=k.includes("@")||k.startsWith('"text.TextBytes.')&&k.includes("_bytes"),q=keys.get(k)!
        const ps:string[]=local?[]:signature(k).tvars
        const decl=arrow(ps)+"Term unitT "+tc(n.t), lhs=q+args(ps)
        const rhs=local?"":original(k,ps)
        const start="-- "+un(k)+"\n",end="abbrev pub "+q+" : "+decl+"\n"+lhs+" = "
        const marked=/\.(is_base_export|is_core_export|op_of|base_name|core_name)"$/.test(k)
        let def:string
        if(head(n.t)===lens){
            if(n.kids[0].kids[0].label!=="X.packRattle_facts_specs_Lemmas_Lens_Lens")throw Error("Lens "+k)
            const a=n.kids[0].kids[1],b=n.kids[1]
            const tuple=withTypes("Bld.tuple2",["F0","F1"],[a.t,b.t])
            const product="(app {A = "+tc(b.t)+"} (app {A = "+tc(a.t)+"} "+tuple+" "+show(a)+") "+show(b)+")"
            def=end+"I.lens "+tc(n.t[1])+" "+tc(n.t[2])+" "+product+" "+rhs+" refl"
        }else if(k==='"native.List.length"'){
            def=end+"I.count A "+show(n)+" (λ xs. refl)"
        }else{
            const body=show(n,marked)
            if(local)def=end+body
            else{
                const t="b"+q, b=group([t,...ps]), eq="eq"+q
                def="abbrev "+t+" : "+decl+"\n"+t+args(ps)+" = "+body+
                "\npub "+eq+" : "+arrow(ps)+"mean "+b+" tt ≡ "+rhs+"\n"+
                (opaque.has(k)?"unfolding "+name(k)+"\n":"")+eq+args(ps)+" = refl\n"+
                end+"I.named "+b+" "+rhs+" "+group([eq,...ps])
            }
        }
        lines.push(start+def+"\n")
        files.set(k,here())
        manifest.push([here(),q,un(k),local?"internal":head(n.t)===lens?"lens":k==='"native.List.length"'?"length":"equation"].join("\t"))
        weight+=def.length
        if(weight>85000)flush()
    }
    flush()
    write("work/equations.tsv",manifest.join("\n")+"\n")
    const k='"Rattle.eval.specs.EvalIr.move"',t=terms.get(k)!.t
    m.save("Quoted",`abbrev pub body : Term unitT ${tc(t)}
body = ${keys.get(k)}

abbrev pub quoted : Term unitT ${tc(t)}
quoted = link body

pub agrees : mean quoted tt ≡ ${name(k)}
agrees = refl

abbrev pub wholeCode : C.Code
wholeCode = quoted.code
`,header+"from sample."+files.get(k)+" use "+keys.get(k))
}
