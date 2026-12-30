// Independent of the expression printer. Pin each interface by name.
// Check the actual preconditions and postconditions exported by Rattle.
export function pins(ids: string[]) {
  return {
    "proofs/Pin.antt": compilePins(ids),
    "plan/proofs/Pin.antt": planPins(ids),
    "jump/proofs/Pin.antt": jumpPins(ids),
    "entry/proofs/Pin.antt": entryPins(ids),
  };
}

function compilePins(ids: string[]) {
  const pins = [`from RattleGenerated.Prelude use ThisTarget
mod Pin {𝓁} ⦃this_target : ThisTarget⦄ where
use Rattle.verified.contracts {𝓁} as c
from RattleDescriptions.Calls use ThisCall
from Prim.Native.Nat use ℕ
from std.Path use ◌≡◌
use Rattle.verified.specs as s
from Rattle.verified.specs.Walk use Out, Row
`];
  for (const name of ids) {
    const W = name + "_words", step = name + "_step", run = name + "_run";
    pins.push(`pub ${step}_pre : (call : ThisCall) (x : s.${W}) → c.${step}-requires tt call x
${step}_pre call x = tt

pub ${step}_post : (call : ThisCall) (x : s.${W}) (z : Row s.${W}) →
  c.${step}-ensures-as-written tt call x z → z ≡ s.${step} x
${step}_post call x z h = h

pub ${name}_pre : (call : ThisCall) (x : s.${W}) (k f b : ℕ) → c.${run}-requires tt call x k f b
${name}_pre call x k f b = tt

pub ${name}_post : (call : ThisCall) (x : s.${W}) (k f b : ℕ) (z : Out s.${W}) →
  c.${run}-ensures-as-written tt call x k f b z → z ≡ s.${run} x k f b
${name}_post call x k f b z h = h
`);
  }
  return pins.join("\n");
}

function planPins(ids: string[]) {
  const pins = [`from RattleGenerated.Prelude use ThisTarget
mod Pin {𝓁} ⦃this_target : ThisTarget⦄ where
use Rattle.plan.contracts {𝓁} as c
from RattleDescriptions.Calls use ThisCall
from Prim.Native.Nat use ℕ
from std.List use List
from std.Path use ◌≡◌
use Rattle.plan.specs as s
use Rattle.verified.specs as v
from Rattle.plan.specs.Commands use Slots, Action
`];
  for (const id of ids) {
    const W = "v." + id + "_words", slots = id + "_slots", steps = id + "_plan";
    for (const [fn, arg, res] of [[steps, `List (ℕ × ${W})`, "List Action"], [slots, W, "Slots"]]) {
      pins.push(`pub ${fn}_pre : (call : ThisCall) (x : ${arg}) → c.${fn}-requires tt call x
${fn}_pre call x = tt

pub ${fn}_post : (call : ThisCall) (x : ${arg}) (z : ${res}) →
  c.${fn}-ensures-as-written tt call x z → z ≡ s.${fn} x
${fn}_post call x z h = h
`);
    }
  }
  return pins.join("\n");
}

function jumpPins(ids: string[]) {
  const pins = [`from RattleGenerated.Prelude use ThisTarget
mod Pin {𝓁} ⦃this_target : ThisTarget⦄ where

use Rattle.jump.contracts {𝓁} as c
from RattleDescriptions.Calls use ThisCall
from RattleOwnership.References use RefValue, MutValue
from Prim.Native.Nat use ℕ
from std.List use List
from std.Option use Option
from Rattle.eval.specs.Code use Code
from Rattle.eval.specs.EvalIr use State
from Rattle.jump.specs use completed, Report
use Rattle.plan.specs as p
use Rattle.verified.specs as v
`];
  for (const id of ids) {
    const fn = id + "_jump";
    const params = `(call : ThisCall) (lim : ℕ) (ci : RefValue Code)
  (bs : RefValue (Option (List Code))) (s : MutValue State) (x : v.${id}_words) (k b : ℕ)`;
    pins.push(`pub ${fn}_pre : ${params} →
  c.${fn}-requires tt call lim ci bs s x k b
${fn}_pre call lim ci bs s x k b = tt

pub ${fn}_post : ${params} (z : Report) →
  c.${fn}-ensures-as-written tt call lim ci bs s x k b z →
  completed p.${id}_slots p.${id}_plan (v.${id}_run x k s.old.fuel b) lim ci.now bs.now s.old z s.new
${fn}_post call lim ci bs s x k b z h = h
`);
  }
  return pins.join("\n");
}

function entryPins(ids: string[]) {
  const pins = [`from RattleGenerated.Prelude use ThisTarget
mod Pin {𝓁} ⦃this_target : ThisTarget⦄ where

use Rattle.entry.contracts {𝓁} as c
use Rattle.entry.specs as e
from RattleDescriptions.Calls use ThisCall
from RattleOwnership.References use RefValue, MutValue
from Prim.Native.Nat use ℕ
from std.List use List
from std.Option use Option
from Rattle.eval.specs.Code use Code
from Rattle.eval.specs.EvalIr use State
from Rattle.jump.specs use Report
`];
  for (const id of ids) {
    const fn = id + "_enter";
    const params = `(call : ThisCall) (lim : ℕ) (ci : RefValue Code)
  (bs : RefValue (Option (List Code))) (s : MutValue State) (k b : ℕ)`;
    pins.push(`pub ${fn}_pre : ${params} →
  c.${fn}-requires tt call lim ci bs s k b
${fn}_pre call lim ci bs s k b = tt

pub ${fn}_post : ${params} (z : Option Report) →
  c.${fn}-ensures-as-written tt call lim ci bs s k b z →
  e.${id}_entered lim ci.now bs.now s.old k b z s.new
${fn}_post call lim ci bs s k b z h = h
`);
  }
  return pins.join("\n");
}
