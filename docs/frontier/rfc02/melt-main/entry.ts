// Show the exported graph and register layout to AnTT. Refl compares
// every field of the input, including the quiet body table and caller.
// A second check evaluates the residual graph to a positive, usable hit.
import {clean} from "../one-evaluator/gen/modules"
import {print, type compile} from "./emit"
import type {V} from "../melt/values"
import {write} from "./stage"

export const scenarios = {f:"increment",sum:"sum",call:"wrapper",tuple:"triple",loaded:"loaded"}
export type MethodName = keyof typeof scenarios
const header = `from Prim.Native.Nat use ℕ
from native.List use get_or
from std.Path use ◌≡◌, refl
from std.Option use Option
from std.Bool use true
from Rattle.eval.specs.EvalIr use State, going
use Rattle.eval.specs.EvalIr as ev
from Rattle.eval.specs.Foreign use Answer
from Rattle.base.specs use ok, int
from Rattle.eval.specs.Lemmas.Machine.BudgetProof use silent-prefix
from melted.Tree use Regs, build
from melted.Checker use Certificate, verdict, right
from melted.Check use Checked
from sample.Guard use step
from sample.Codec use putMoved
from sample.Landings use Example, constants, increment, sum, wrapper, triple, loaded
use sample.WholeHit as H
from Rattle.eval.specs.Lemmas.Machine.Budget use Silent`

export function entryFile(dir:string,name:MethodName,q:V,graph:ReturnType<typeof compile>,values:bigint[],moves:number,answer:bigint){
    const which=scenarios[name]
    const data=print(graph.blocks,graph.tickets,q)
    const first=data.indexOf("abbrev ")
    const count=moves-1
    const source=data.slice(0,first)+header+"\n\n"+data.slice(first)+`
abbrev pub example : Example
example = ${which}

pub fixed : quiet ≡ constants example
fixed = refl

pub same : (r : Regs) → build r block·0.state ≡ (putMoved (going (example.start r))).0
unfolding native.List.replicate
same r = refl

abbrev pub start : (r : Regs) → H.Entry example.limit example.top example.bodies program (example.start r)
unfolding native.List.replicate
start r = record { index = 0; block = block·0; regs = r; found = refl; facts = tt;
  initial = (putMoved (going (example.start r))).1 }

abbrev pub registers : Regs
registers = record { n = λ i. get_or [ ${values.join(", ")} ] i 0; v = λ _. C.num 0 }

abbrev pub result : Option (ℕ × State)
result = H.attempt example.limit example.top example.bodies program ${moves} ${count}
    (example.start registers) (some (start registers))

abbrev pub pause : State
pause = elim result [ none ↦ example.start registers | some u ↦ u.1 ]

pub madeProgress : result ≡ some (${count}, pause)
unfolding start
madeProgress = refl

pub hit : Checked step quiet program →
    Silent example.limit example.top example.bodies ${count} (example.start registers) pause
hit accepted = (H.hit example.limit example.top example.bodies program accepted ${moves} ${count}
    (example.start registers) (some (start registers)) ${count} pause madeProgress).1

pub answer : (w : Certificate) → verdict step quiet program w ≡ true →
    (S : Type 0) (fa : Answer S) (s : S) →
    ev.s_listen_with fa ${moves} example.limit example.top example.bodies (example.start registers) s ≡
      (ev.stopped (ev.finished (ok (int ${answer}))) pause.m, s)
unfolding start
answer w accepted S fa s = silent-prefix example.limit example.top example.bodies fa ${count} ${moves}
    (example.start registers) pause s omega (hit (right step quiet program w accepted))
`
    write(dir+"/src/Graph"+which[0].toUpperCase()+which.slice(1)+".antt",clean(source))
}
