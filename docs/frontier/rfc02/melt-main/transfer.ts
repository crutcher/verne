// The two checks are independent. H.hit uses a certificate for the
// original quoted move. Next uses only EvalIr and the method's IR.
// Lift composes them for every prefix, not just the samples.
import {resolve} from "node:path"
import {clean} from "../one-evaluator/gen/modules"
import {antt,index,read,write} from "./stage"
import {range,scalar,sequence,type Points} from "./points"
import {shape,type Name} from "./open"
import {list} from "./lower"

export const moduleOf = {f:"Increment",sum:"Sum",tuple:"Tuple",vector:"Vector"}

function machine(name:Name, slots:number, values:number, {ctors,rows,edges,first}:Points) {
    const vector=name==="vector", loop=slots===5
    const ops=name==="sum"?[43,60,45]:[43]
    const globals=ops.map(n=>`(op${n} : ev.read_global [ ${n} ] s.m.process ≡ ok (function ${n===43?"builtins-COUNT":n===60?"(builtins-COUNT + 16)":"(suc builtins-COUNT)"} [ ${n} ]))`)
    const prefix=`from Prim.Native.Nat use ℕ, suc, zero, ◌+◌, ◌%◌
from native.List use set
from native.Bool use ltb
from std.Bool use Bool, cond, false, true
from std.List use List, [], ◌∷◌, ◌++◌
from std.Option use some, none
from std.Path use ◌≡◌, refl, sym, subst
from Rattle.ir.specs use CodeInfo
from Rattle.base.specs use Value, function, ref, ok, tuple, int, bool, vcons, vnil, nothing
from Rattle.types.types use builtins-COUNT, builtins-VECTOR_ANY
use Rattle.base.specs.Int64 as signed
use Rattle.eval.specs.EvalIr as ev
use Rattle.eval.specs.Process as pr
use Rattle.eval.specs.Arrays as ar
from Rattle.eval.specs.Lemmas.Machine.Budget use Silent
from sample.Lift use Cell, word, flag, named, blank, frame, install, Next, inject, Selected, lift
from sample.Inputs use sampleContext
from sample.Slice use proc
from sample.${loop?"Bodies use loop as method":moduleOf[name]+" use method"}
from sample.Vector use fixed, heap, vector, elements

abbrev plus : ℕ → ℕ → ℕ
plus x y = x + y
abbrev modulo : ℕ → ℕ → ℕ
modulo x y = x % y

pub record Args : Type 0 where
  pub x : ℕ${loop?"\n  pub y : ℕ\n  pub z : ℕ":""}${vector?"\n  pub addr : ℕ\n  pub name : List ℕ\n  pub mem : ℕ\n  pub tail : List Cell":""}
${range(slots+values).filter(i=>i!==1).map(i=>"  pub u"+i+" : Cell").join("\n")}

pub data Point : Type 0 where
  ${ctors.join("\n  ")}

abbrev pub start : Args → Point
start a = ${first}

abbrev smallProcess : Args → pr.Process
smallProcess a = ${vector?"record (proc (sampleContext method 500) 118) { heap = heap a.x a.y a.z }":"proc (sampleContext method 500) "+(loop?118:name==="sum"?115:102)}

abbrev pub small : Args → Point → ℕ → ev.State
${rows.map(({pc,pat,frame})=>`small a ${pat} f = frame (smallProcess a) ${pc} f
    ${list(frame.slice(0,slots))}
    ${list(frame.slice(slots))}`).join("\n")}

-- Only the vector has a reference to relocate. It occurs in slot 2
-- and in the value of statement 3 once that statement has executed.
abbrev pub place : ℕ → ev.State → Args → ev.State → ev.State
place k s a t =
  let fr = t.m.frame in
  ${vector?`let refCell = some (vector a.addr a.name) in
  install k s t (set fr.slots 1 refCell) (cond (ltb 3 t.pc) (set fr.values 2 refCell) fr.values)`:"install k s t fr.slots fr.values"}

pub record Fits (k : ℕ) (s : ev.State) (a : Args) : Type 0 where
  pub clean : s.m.process.trace ≡ []
${globals.map(g=>"  pub "+g.slice(1,-1)).join("\n")}
${vector?`  pub parts : ar.parts s.m.process.heap a.addr ≡ some (a.mem, 3)
  pub memory : ar.slots s.m.process.heap a.mem ≡ some (elements a.x a.y a.z ++ a.tail)`:""}

mod _ (lim : ℕ) (top : CodeInfo) (bs : List CodeInfo) (k : ℕ) (ci : CodeInfo)
      (body : Selected top (some bs) k ci method)
      (s : ev.State) (a : Args) (okAt : Fits k s a) where
`
    const branch=(pc:number,pat:string)=>{
        const need=["body"]
        const n=name==="sum"?({3:60,7:43,12:45} as Record<number,number>)[pc]:pc===(loop?14:1)?43:undefined
        if(n) need.push("okAt.op"+n)
        if(vector && (pc===4 || pc===19)) {
            need.push("okAt.parts")
            // The final iterate compares the size and skips the memory read.
            if(pat!==edges.findLast(e=>e.pc===19)?.pat) need.push("okAt.memory")
        }
        return need.length===1?need[0]:"("+need.join(", ")+")"
    }
    const proof=`  pub next : Next method lim top (some bs) Point (small a) (place k s a)
  unfolding Rattle.eval.specs.BaseNames.is_base_export Rattle.eval.specs.Ops.op_of
    Rattle.eval.specs.Builtins.call Rattle.eval.specs.Builtins.printed_raw
    Rattle.eval.specs.NamedTuples.call_full Rattle.eval.specs.NamedTuples.printed
${edges.map(({pc,pat,to})=>`  next ${pat} zero u h = absurd cc
  next ${pat} (suc f) u h = ${to?`(${to}, f, inject (sym h), rw ${branch(pc,pat)} refl)`:"absurd cc"}`).join("\n")}

  pub transfer : (n f : ℕ) (t : ev.State) →
      Silent 1 method (some [ method ]) n (small a (start a) f) t →
      Silent lim top (some bs) n (place k s a (small a (start a) f)) (place k s a t)
  transfer n = lift method lim top (some bs) Point (small a) (place k s a) next
    (λ t. (refl, rw okAt.clean refl)) n (start a)
`
    return clean(prefix+proof)
}

export function prepare(dir:string,vector:boolean) {
    for(const file of vector?["Vector","Tuple","Lift"]:["Tuple","Lift"])
        write(dir+"/src/"+file+".antt",read(import.meta.dir+"/"+file+".antt"))
    index(dir)
    if(vector) write(dir+"/vector.nf",antt(dir,"nf","--shared","--whole","src/Vector.antt","input")+"\n")
}
export function transfer(dir:string,name:Name) {
    const points=name==="f" || name==="sum"?scalar(dir,name):sequence(dir,name)
    const {slots,values}=shape(dir,name)
    const file="src/Transfer"+moduleOf[name]+".antt"
    write(dir+"/"+file,machine(name,slots,values,points))
    index(dir)
    antt(dir,"check",file)
}
if(import.meta.main) {
    const dir=resolve(process.argv[2])
    prepare(dir,process.argv.includes("vector"))
    for(const name of process.argv.slice(3)) transfer(dir,name as Name)
}
