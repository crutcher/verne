// Generate an executable matcher with a proof. No comparison here
// walks the other methods, all declarations, or the whole process.
import {resolve} from "node:path"
import {clean} from "../one-evaluator/gen/modules"
import {print} from "./emit"
import {takes,witness} from "./witness"
import {list} from "./lower"
import {range} from "./points"
import {melt,shape,type Name} from "./open"
import {moduleOf,prepare,transfer} from "./transfer"
import {antt,index,read,write} from "./stage"

type Result = ReturnType<typeof melt>[number]

function bind(checks:string[][],answer:string) {
    return checks.map(([k,v])=>`bind (${v}) (λ ${k}.\n  `).join("")+answer+")".repeat(checks.length)
}

function recognize(name:Name,slots:number,values:number) {
    const vector = name==="vector"
    const arg = vector?"(some (ref d c nm))":slots===2 || slots===3?"(some (int x))":
        "(some (tuple (vcons (int x) (vcons (int y) (vcons (int z) vnil)))))"
    const names = range(slots+values).map(i=>"u"+i)
    names[1]=arg
    const pat = (xs:string[])=>"("+xs.join(" ∷ ")+" ∷ [])"
    const fields = names.flatMap((v,i)=>i===1?[]:[v+" = "+v])
    if(vector) fields.push("addr = c","name = nm","mem = ps.0","x = ws.0","y = ws.1","z = ws.2","tail = ws.3")
    else if(slots===5) fields.push("x = x","y = y","z = z")
    else fields.push("x = x")
    const globals = name==="sum"?[43,60,45]:[43]
    const checks = globals.map(n=>["g"+n,`resolves ${n===43?"builtins-COUNT":n===60?"(builtins-COUNT + 16)":"(suc builtins-COUNT)"} ${n} (ev.read_global [ ${n} ] s.m.process)`])
    const fits = ["clean = t",...globals.map(n=>"op"+n+" = g"+n)]
    let sl="refl"
    if(vector) {
        checks.push(["tag","same d builtins-VECTOR_ANY"],["ps","size (ar.parts s.m.process.heap c)"],
            ["ws","words (ar.slots s.m.process.heap ps.0)"])
        fits.push("parts = ps.1","memory = ws.4")
        sl=`(λ i. [ u0, some (ref (tag i) c nm), u2, u3, u4 ])`
    }
    return `abbrev cells : (k : ℕ) (s : ev.State) → s.m.process.trace ≡ [] → (sl vs : List Cell) →
    Option ((a : Args) × Fits k s a ×
      (sl ≡ (place k s a (initial a s.fuel)).m.frame.slots) ×
      (vs ≡ (place k s a (initial a s.fuel)).m.frame.values))
cells k s t ${pat(names.slice(0,slots))} ${pat(names.slice(slots))} =
  ${bind(checks,`some (record { ${fields.join("; ")} }, record { ${fits.join("; ")} }, ${sl}, refl)`)}
cells k s t _ _ = none

abbrev pub recognize : (k : ℕ) (s : ev.State) →
    Option ((a : Args) × Fits k s a × (s ≡ place k s a (initial a s.fuel)))
recognize k s =
  let m = s.m in let fr = m.frame in
  ${bind([["p","absent s.pending"],["b","same s.code k"],["j","same s.pc 1"],
    ["t","empty m.process.trace"],["z","cells k s t fr.slots fr.values"]],
    `some (z.0, z.1, λ i. record s { pending = p i; code = b i; pc = j i;
    m = record m { frame = record fr { slots = z.2 i; values = z.3 i } } })`)}

`
}

function source(dir:string,{name,graph,q,samples}:Result) {
    const {slots,values}=shape(dir,name)
    const data=print(graph.blocks,graph.tickets,q)
    const first=data.indexOf("abbrev ")
    const carry=range(slots+values).filter(i=>i!==1)
    const words=slots===5?["x","y","z"]:["x"]
    const mod=moduleOf[name]
    const method=slots===5?"Bodies use loop as method":mod+" use method"
    const header=`from Prim.Native.Nat use ℕ, suc, ◌+◌
from native.List use get_or, get_elem? as lookup
from std.List use List
from std.Option use Option
from std.Bool use true
from std.Path use ◌≡◌, refl, sym, subst
from Rattle.ir.specs use CodeInfo
from Rattle.base.specs use int, tuple, vcons, vnil, ref
from Rattle.types.types use builtins-COUNT, builtins-VECTOR_ANY
use Rattle.eval.specs.Arrays as ar
use Rattle.eval.specs.EvalIr as ev
from Rattle.eval.specs.Foreign use Answer
from Rattle.eval.specs.Lemmas.Machine.Budget use Row, Silent, Sound, listen
from Rattle.eval.specs.Lemmas.Machine.BudgetProof use budget
from melted.Tree use Regs, build
from melted.Checker use Certificate, verdict, right
from melted.Check use Checked
from sample.Guard use step
from sample.Codec use putMoved, putField8
use sample.WholeHit as H
use sample.Listener as L
from sample.Listener use bind
from sample.Lift use sameYes, emptyYes, resolvesYes, foundYes, found, absent, same, empty, resolves, Selected, Cell
from sample.Vector use size, words, sizeYes, wordsYes
from sample.${method}
from sample.Transfer${mod} use Args, Fits, small, start, place, transfer

`
    const proof=`
pub fixed : quiet ≡ H.quiet 1 method (some [ method ])
fixed = refl

abbrev pub initial : Args → ℕ → ev.State
initial a = small a (start a)

abbrev pub registers : Args → ℕ → Regs
registers a f = record {
  n = λ i. get_or ${list(["f",...words.map(x=>"a."+x)])} i 0;
  v = λ i. get_or ${list(carry.map(i=>"(putField8 a.u"+i+").0"))} i (C.num 0) }

pub sameTree : (a : Args) (f : ℕ) → build (registers a f) block·0.state ≡ (putMoved (ev.going (initial a f))).0
sameTree a f = refl

abbrev pub landing : (a : Args) (f : ℕ) → H.Entry 1 method (some [ method ]) program (initial a f)
landing a f = record { index = 0; block = block·0; regs = registers a f;
  found = refl; facts = tt; initial = (putMoved (ev.going (initial a f))).1 }

abbrev pub attempt : Args → ℕ → ℕ → ℕ → Option (ℕ × ev.State)
attempt a f g n = H.attempt 1 method (some [ method ]) program g n (initial a f) (some (landing a f))

${recognize(name,slots,values)}
mod _ (lim : ℕ) (top : CodeInfo) (bs : List CodeInfo) (k : ℕ) (ci : CodeInfo)
      (body : Selected top (some bs) k ci method)
      (accepted : Checked step quiet program) where
  pub hit : (s : ev.State) (a : Args) → Fits k s a →
      (f g n j : ℕ) (u : ev.State) → attempt a f g n ≡ some (j, u) →
      Silent lim top (some bs) j (place k s a (initial a f)) (place k s a u)
  hit s a fits f g n j u h =
    transfer lim top bs k ci body s a fits j f u
      (H.hit 1 method (some [ method ]) program accepted g n
        (initial a f) (some (landing a f)) j u h).1

  abbrev pub offer : ℕ → ℕ → (s : ev.State) → L.Offer lim top (some bs) s
  offer g n s = bind (recognize k s) (λ x.
    bind (found (attempt x.0 s.fuel g n)) (λ h.
      let t = place k s x.0 h.0.1 in
      some (h.0.0, t, subst (λ r. Silent lim top (some bs) h.0.0 r t) (sym x.2)
        (hit s x.0 x.1 s.fuel g n h.0.0 h.0.1 h.1))))

  abbrev pub shortcut : ℕ → ℕ → Row
  shortcut g n = L.row lim top (some bs) (offer g n)

  pub sound : (g n : ℕ) → Sound lim top (some bs) (shortcut g n)
  sound g n = L.sound lim top (some bs) (offer g n)

${takes(name==="sum",name==="vector")}
${samples.map((s,i)=>witness(i,values,s)).join("\n")}
pub listener : (lim : ℕ) (top : CodeInfo) (bs : List CodeInfo) (k : ℕ) (ci : CodeInfo)
    (body : Selected top (some bs) k ci method)
    (w : Certificate) (ok : verdict step quiet program w ≡ true) (g n : ℕ) →
    (S : Type 0) (fa : Answer S) (turns : ℕ) (s : ev.State) (x : S) →
    listen lim top (some bs)
      (shortcut lim top bs k ci body (right step quiet program w ok) g n) fa turns s x ≡
    ev.s_listen_with fa turns lim top (some bs) s x
listener lim top bs k ci body w ok g n =
  let h = right step quiet program w ok in
  budget lim top (some bs) (shortcut lim top bs k ci body h g n)
    (sound lim top bs k ci body h g n)
`
    return clean(data.slice(0,first)+header+data.slice(first)+proof)
}

export function openGraphs(dir:string,vector:boolean) {
    prepare(dir,vector)
    for(const item of melt(dir,vector)) {
        transfer(dir,item.name)
        const file="src/Open"+moduleOf[item.name]+".antt"
        write(dir+"/"+file,source(dir,item))
        index(dir)
        antt(dir,"check",file)
    }
}
if(import.meta.main) openGraphs(resolve(process.argv[2]),process.argv.includes("--vector"))
