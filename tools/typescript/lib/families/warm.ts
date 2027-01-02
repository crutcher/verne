// Writes lemmas/Warm.antt: the prelude's process with the types of the families' calls in its store, as those calls leave it.
import type { Kind, Method } from "./evaluate";

const places = [10, 12, 7, 13, 8, 14, 9, 15, 11, 16]; // Int64, UInt8, Int8, ... in the prelude's type store
const sample: Record<Kind, string> = { T: "", type: "", int64: "int 0", bool: "bool true", chr: "chr 0", missing: 'instance 229 (bytes "Missing") (tuple vnil)', core: 'module_v 2 (bytes "Core")', ifelse: 'symbol (bytes "ifelse")', sizeof: 'symbol (bytes "sizeof")' };
/** `calls`: a function and its arguments' kinds. */
export function warmText(methods: Method[]): string {
  const rows = new Map<string, Set<string>>(), kinds = new Set<Kind>();
  for (const m of methods) {
    const shape = m.args.map(k => (k === "T" ? "t" : k === "type" ? "own t 0 known" : (kinds.add(k), `at_${k}`))).join(" ∷ ");
    // A method for `::Type{T}` is asked for by the type's own type first, and then by `Type{T}`.
    for (const s of m.args.includes("type") ? [shape.replaceAll("own t", "egal t"), shape] : [shape]) { const set = rows.get(s) ?? new Set<string>(); set.add(m.f); rows.set(s, set); }
  }
  const shapes = [...rows].map(([shape, fs]) => {
    const list = `(${[...fs].map(f => `bytes "${f}"`).concat("[]").join(" ∷ ")})`;
    return / t /.test(` ${shape} `) ? places.map(t => `calls (λ t. ${shape} ∷ []) ${t} ${list}`).join(" ++ ") : `calls (λ t. ${shape} ∷ []) 0 ${list}`;
  });
  // `Integer(x)` is asked for by `Integer`'s own type, `TypeEgal{Integer}`.
  const integers = places.map(t => `Tuple (egal 2 0 known ∷ ${t} ∷ [])`).concat("[]").join(" ∷ ");
  const casts = places.flatMap(t => [...places.map(f => `calls (λ t. t ∷ egal ${t} 0 known ∷ []) ${f} (bytes "%" ∷ [])`), `calls (λ t. t ∷ own ${t} 0 known ∷ []) ${t} (bytes "%" ∷ [])`]).join(" ++ ");
  return `-- Written by \`families.ts\`: the prelude's process, with the types of the families' calls in its type store, as such calls leave it.
from Prim.Native.Nat use ℕ, suc
from std.Bool use cond, true
from std.List use List, [], ◌∷◌, ◌++◌
from std.Option use some, none
from text.TextBytes use bytes
from Rattle.base.specs use Value, bool, chr, int, instance, module_v, symbol, tuple, vnil
from Rattle.ir.specs use base
from native.Bool use eqb
from Rattle.types.types use Node, Tuple, TypeEgal, TypeOf
use Rattle.types.specs.Typeof as tf
from Rattle.eval.specs.Process use Process, Store, Defs
use Rattle.lower.specs.Lemmas.Calls as cl
use Rattle.prelude_laws.specs.Lemmas.ParsedPrelude as pp
-- The place of a value's type in the prelude's type store.
abbrev pub place : Value → ℕ
place v = elim (tf.typeof_v (Defs.store (Store.defs (Process.store pp.P))) v).1 [ | some h ↦ h | none ↦ 0 ]
abbrev pub handle : List ℕ → ℕ
handle f = place (cl.named_in (Store.version (Process.store pp.P)) pp.P base f)
${[...kinds].map(k => `abbrev pub at_${k} : ℕ\nat_${k} = place (${sample[k]})`).join("\n")}
-- The types of the integer types themselves, and of \`Integer\`, as arguments, where the prelude has none yet, and the places of such types: \`TypeEgal{T}\`, and \`Type{T}\`, which a method whose argument is \`::Type{T}\` for every \`T\` asks for next.
abbrev pub own_types : List Node
own_types = ${places.filter(t => t !== 15).map(t => `TypeEgal 22 ${t}`).join(" ∷ ")} ∷ TypeEgal 22 2 ∷ []
abbrev pub known : List Node
known = Defs.store (Store.defs (Process.store pp.P)) ++ own_types
abbrev pub egal : ℕ → ℕ → List Node → ℕ
egal t n [] = 0
egal t n (TypeEgal a b ∷ ns) = cond (eqb b t) n (egal t (suc n) ns)
egal t n (other ∷ ns) = egal t (suc n) ns
abbrev pub own : ℕ → ℕ → List Node → ℕ
own t n [] = 0
own t n (TypeOf b ∷ ns) = cond (eqb b t) n (own t (suc n) ns)
own t n (other ∷ ns) = own t (suc n) ns
abbrev pub calls : (ℕ → List ℕ) → ℕ → List (List ℕ) → List Node
calls args t [] = []
calls args t (f ∷ fs) = Tuple (handle f ∷ args t) ∷ calls args t fs
abbrev pub call_types : List Node
call_types = own_types ++
  ${casts} ++
  (${integers}) ++
  ${shapes.join(" ++\n  ")}
abbrev pub warm : Process
warm = record pp.P { store = record (Process.store pp.P) { defs = record (Store.defs (Process.store pp.P)) { store = Defs.store (Store.defs (Process.store pp.P)) ++ call_types } } }
`;
}
