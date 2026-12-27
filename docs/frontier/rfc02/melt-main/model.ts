// Generate the representation relation from the same standalone declarations
// that drive quotation. Context pairs are Term.prod. Data tuples, including
// pairs, have a trailing zero just like the field spine of a record.
import {resolve} from "node:path"
import {clean} from "../one-evaluator/gen/modules"
import type {T, Ctor} from "../one-evaluator/gen/core"
import {write, read, index} from "./stage"

export const ids = (n:number,p="p") => Array.from({length:n},(_,i)=>p+i)
export const group = (xs:string[]) => xs.length>1 ? "("+xs.join(" ")+")" : xs[0]
export const args = (xs:string[]) => xs.map(x=>" "+x).join("")
export const arrow = (ns:string[],t="Ty") => ns.length ? "("+ns.join(" ")+" : "+t+") → " : ""
export const hide = (ns:string[]) => ns.map(x=>" {"+x+"}").join("")
export const rels = (rs:string[]) => rs.reduceRight((y,x)=>"(Times "+x+" "+y+")","(Is (num 0))")
export const prefix = `from Prim.Native.Nat use ℕ, zero, suc, Ordering, lt, eq, gt
from Prim.Native.Char use Char, char
from Prim.Native.String use String, [] as []ˢ, ◌∷◌ as ◌∷ˢ◌
from std.List use List, [], ◌∷◌
from std.Option use Option, some, none
from std.Bool use Bool, false, true
from std.Path use refl, subst, sym, ◌≡◌
from terms.Term use Ty, Term, dataT, delayT, El, Rep, prod, arr, base, Times, natT, unitT
from terms.Sound use Eval, leftE, rightE, litE, lamE, callE, identE, zeroE, sucE, combine, fixE
from machine.Core use V, Code, num, pair
use machine.Core as C
from terms.Local use pick, behind, fastApp
from terms.Rules use Is, Later, later, laterE, make, exactPair, first, second, atL, atR, test, testE, armE, cases, change, tag, after
`
export type Model = Awaited<ReturnType<typeof model>>
export async function model(dir:string) {
    process.chdir(dir)
    const core=await import(dir+"/quoter/core.ts")
    const types=await import(dir+"/quoter/types.ts")
    const alphabet=await import(dir+"/quoter/alphabet.ts")
    const {data,records,formals,nat,char,list,str,unit,head,arr,tail}=core
    const {ty,name,imports}=types
    const {stem}=alphabet
    // Pairs have primitive names. Larger products and their projections
    // are indexed by arity in the quotation alphabet.
    const sizes = new Set([2])
    for(const label of read(dir+"/work/labels").split("\n")){
        const match=/^X\.(?:tuple|field)(\d+)/.exec(label)
        if(match && +match[1]>2)sizes.add(+match[1])
    }
    const tupleSizes=[...sizes].sort((a,b)=>a-b)
    const symbols:string[]=[]
    const family=(d:string):Ctor[]=>alphabet.group(d).flatMap((x:string)=>data.get(x))
    const number=(c:Ctor)=>family(c.owner).indexOf(c)
    const tn=(d:string)=>d===nat?"natT":d===unit?"unitT":"t"+stem(d)
    const tc=(t:T):string=>{
        const [h,...xs]=arr(t) as [string,...T[]]
        const f=h==="×"?"tTuple"+xs.length:h==="→"?"arr":h.startsWith('"')?tn(h):h.replace(/^History/,"history")
        return group([f,...xs.map(tc)])
    }
    function pat(c:Ctor,xs:string[]){
        const d=c.owner
        if(d===list||d===str) {
            const ext=d===str?"ˢ":""
            return xs.length?"("+xs.join(" ∷"+ext+" ")+")":"[]"+ext
        }
        return group([d===nat?tail(c.key):name(c.key),...xs])
    }
    function save(file:string,body:string,uses="",withShapes=true) {
        let pre=prefix
        if(file.startsWith("Chain"))pre=pre.replace(", lt, eq, gt","").replace(/^from (terms.Local|machine.Core) use .*$/gm,"")
        if(file==="Eliminate"||file==="Codec")pre=pre.replace(", base, ",", ")
        if(file==="Codec")pre=pre.replace("Ty, Term, ","")
        const src=pre+imports().replace("use std.List.Defs as","use std.List as")+"\n"+(withShapes?"from sample.Shapes use "+symbols.join(", ")+"\n":"")+uses+"\n\n"+body
        write(dir+"/src/"+file+".antt",clean(src))
    }
    function shapes(){
        const defs:string[]=[],seen=new Set([nat,unit,char,'"Prim.⊥"'])
        defs.push("abbrev pub scalar : Char → ℕ\nscalar (char n h) = n\n\nabbrev pub "+tn(char)+" : Ty\n"+tn(char)+" = base Char (λ x. num (scalar x))")
        symbols.push(tn(char),"scalar")
        for(const n of tupleSizes){
            const k="tTuple"+n,ns=ids(n,"F")
            symbols.push(k)
            defs.push("abbrev pub "+k+" : "+arrow(ns)+"Ty\n"+k+args(ns)+" = dataT ("+
                ns.map(x=>"El "+x).join(" × ")+") (λ x. "+rels(ns.map((x,i)=>"(Rep "+x+" x."+i+")"))+")")
        }
        function visit(t:T) {
            if(typeof t!=="string") {t.forEach(visit);return}
            if(!t.startsWith('"') || seen.has(t) || t.startsWith('"sample.'))return
            const ds:string[]=alphabet.group(t)
            ds.forEach(d=>seen.add(d))
            const rs:string[]=[],ts:string[]=[]
            for(const d of ds){
                const ps:string[]=formals(d), row=records.get(d), rel="rel"+stem(d)
                const a=args(ps), src=group([name(d),...ps.map(p=>"(El "+p+")")])
                const lines=["pub "+rel+" : "+arrow(ps)+src+" → V → Type 0"]
                const declare=(name:string)=>{symbols.push(name);return name}
                declare(rel)
                if(row){
                    const parts=row.map((f:any)=>{
                        const t=ty(f.ty)
                        visit(t)
                        return "(Rep "+tc(t)+" x."+f.key+")"
                    })
                    lines.push(rel+a+" x = "+rels(parts))
                }else for(const c of data.get(d) as Ctor[]){
                    const vs=ids(c.fields.length)
                    const fields=c.fields.map((f,i)=>{
                        const t=ty(f)
                        visit(t)
                        const r=ds.includes(head(t))?"rel"+stem(head(t))+a:"Rep "+tc(t)
                        return "("+r+" "+vs[i]+")"
                    })
                    const payload=d===list && vs.length?"(Times "+fields.join(" ")+")":rels(fields)
                    lines.push(rel+a+" "+pat(c,vs)+" = tag "+number(c)+" "+payload)
                }
                rs.push(lines.join("\n"))
                ts.push("abbrev pub "+declare(tn(d))+" : "+arrow(ps)+"Ty\n"+tn(d)+a+" = dataT "+src+" ("+rel+a+")")
            }
            defs.push(ds.length>1?"abbrev mutual\n  "+rs.join("\n").replaceAll("\n","\n  "):"abbrev "+rs[0],...ts)
        }
        for(const d of [...data.keys(),...records.keys()])visit(d)
        save("Shapes",defs.join("\n\n"),"",false)
    }
    return {dir,core,types,alphabet,family,number,tn,tc,pat,save,shapes,symbols,tupleSizes}
}
if(import.meta.main){
    const m=await model(resolve(process.argv[2]))
    m.shapes()
    index(m.dir)
}
