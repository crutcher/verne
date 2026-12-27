// Propose the relation at each pc. AnTT checks both moves of every
// proposed edge, including the process, the callers and all results.
import {list,lower} from "./lower"
import {infer,cells,pattern} from "./link"
import {quote,tuple,items} from "./quote"
import {antt,index,read,write} from "./stage"
import type {Name} from "./open"

type Row = {pat:string, pc:number, frame:string[]}
type Edge = {pat:string, pc:number, to?:string}
export type Points = {ctors:string[], rows:Row[], edges:Edge[], first:string}

export function range(n:number) {
    return Array.from({length:n},(_,i)=>i)
}
export function scalar(dir:string,name:"f"|"sum"):Points {
    const m = lower(name)
    const form = read(dir+"/"+name+".nf").trim()
    const groups = quote(m,form,form.split(". ")[0].split(" ").filter(x=>/^n\d+$/.test(x)))
    const types = infer(groups)
    const ctors = types.map((ts,i)=>"at"+(i+1)+" : "+[...ts.filter(t=>!t.startsWith("(")),"Point"].join(" → "))
    const rows = types.map((ts,i)=>{
        const frame=cells(ts)
        return {pc:i+1,pat:pattern(i+1,ts,frame),frame}
    })
    const edges = groups.flat().map(({before,after})=>{
        const pc=before.pc, ts=types[pc-1], input=cells(ts)
        before.cells.forEach(({term},i)=>{if(term.startsWith("(flag "))input[i]=term})
        const out=after.cells.map(({term})=>term.replace(/z(\d+)/g,(_,i)=>input[+i]))
        return {pc,pat:pattern(pc,ts,input),to:after.pc?pattern(after.pc,types[after.pc-1],out):undefined}
    })
    const first=pattern(1,types[0],types[0].map((_,i)=>i===1?"(word a.x)":"a.u"+i))
    return {ctors,rows,edges,first}
}

// Compute the tuple schedule with every stale cell left abstract.
// A vector can propose the same path with a reference in place of the
// tuple. This is a proposal only. Even its iterate moves are rechecked
// on the vector version of EvalIr, with the two live heap lookups.
export function sequence(dir:string,name:"tuple"|"vector"):Points {
    const stale=range(28).filter(i=>i!==1).map(i=>"u"+i)
    const sl=list(["u0","some (triple x y z)","u2","u3","u4"])
    const vs=list(stale.slice(4))
    const probe=`from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from std.Option use some
from sample.Slice use Context
from sample.Tuple use Snapshot, collect, frame, triple
from sample.Lift use Cell

abbrev pub path : Context → ℕ → ℕ → ℕ → ${stale.map(()=>"Cell → ").join("")}List Snapshot
path c x y z ${stale.join(" ")} = collect c 60 (frame c 1 60 ${sl} ${vs})
`
    write(dir+"/src/PathProbe.antt",probe)
    index(dir)
    const nf=antt(dir,"nf","--whole","src/PathProbe.antt","path")
    write(dir+"/path.nf",nf+"\n")
    const data=items(nf.slice(nf.indexOf(". ")+2)).map(s=>tuple(s,3))
    if (data.length!==59 || data[58][0]!=="23") throw Error("Unexpected loop")
    const input=items(data[0][1])[1]
    function term(s:string) {
        if (s===input && name==="vector") return "(some fixed)"
        return s.replaceAll("Rattle.base.specs.","").replaceAll("std.Bool.","")
            .replaceAll("Prim.Native.Nat.◌%◌","modulo").replaceAll("Prim.Native.Nat.◌+◌","plus")
            .replace(/\b([xyz]|u\d+)\b/g,"a.$1")
    }
    const rows=data.map(([pc,sl,vs],i)=>({pat:"at"+i,pc:+pc,frame:[...items(sl),...items(vs)].map(term)}))
    const ctors=rows.map(r=>r.pat+" : Point")
    const edges=rows.map(({pat,pc},i)=>({pat,pc,to:rows[i+1]?.pat}))
    return {ctors,rows,edges,first:"at0"}
}
