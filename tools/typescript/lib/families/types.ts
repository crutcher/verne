// Writes lemmas/FamilyTypes.antt: what the built-in functions of types give for integers: `typeof`, `isa`, `convert`, `T(x)`, `Integer(x)`, `typeassert`, `Core.sizeof`, and `rem(x, 2)`.
import { KINDS } from "./operators";

interface T { tm: string; name: string; bits: number; signed: boolean; k?: string }
const types: T[] = [{ tm: "int64", name: "Int64", bits: 64, signed: true }, ...KINDS.map(k => {
  const m = k.match(/^([ui])(\d+)k$/)!; return { tm: `(sized ${k})`, name: `${m[1] === "u" ? "UInt" : "Int"}${m[2]}`, bits: Number(m[2]), signed: m[1] === "i", k };
})];
const val = (t: T) => (t.k ? `fixed ${t.k}` : "int");
const P = "bs0 w0 wm.warm";
/** A builtin of the prelude's process gives `v` for `vs`. `more`: what is left after computing. */
const answered = (f: string, vs: string, n: string, v: string, more = "") => `bu.answered ${P} (${f}) (${vs}) (bytes "${n}") (${v}) (λ m. dr.same) (dr.same-path dr.same${more && " ∙ " + more})`;
const operator = (f: string, vs: string, n: string, v: string, more: string) => `bu.operator bs w p (${f}) (${vs}) (bytes "${n}") (${v}) (λ m. dr.same) dr.same refl ${more}`;
/** The conversion's outcome, from the word that \`it.convert\` gives. */
const word = (f: T, t: T, p: string, call = false) => {
  const o = `elim q [ none ↦ stop (inexact_to (bytes "${f.bits === t.bits ? "convert" : "trunc"}") (bytes "${t.name}") (num ${f.tm} x)) | some u ↦ done (${val(t)} u) ]`;
  return `ap (λ q. (${call ? `bl.fill (bl.op_of (bytes "${t.name}")) (num ${f.tm} x ∷ []) (${o})` : o}, cl.hush ${p})) (cv.converted ${f.tm} ${t.tm} x a b)`;
};
/** A law for each of the ten types. */
const each = (name: string, binds: string, type: string, line: (t: T) => string, open = "running parsing", lvl = "1", ind = "") =>
  [`abbrev ${name}-Law : IntType → Type ${lvl}`, `${name}-Law T = ${binds}${type}`, `pub ${name} : (T : IntType) → ${name}-Law T`, `unfolding ${open}`, `${name} = by_type ${name}-Law`, ...types.map(t => `  (${line(t)})`)].map(l => ind + l).join("\n");
/** A law for each of the hundred pairs of types. */
const pairs = (name: string, binds: string, type: string, line: (f: T, t: T) => string, open: string, ind = "") =>
  [`abbrev ${name}-Law : IntType → IntType → Type 1`, `${name}-Law F T = ${binds}${type}`,
    ...types.flatMap((f, i) => [`${name}-${i} : (T : IntType) → ${name}-Law ${f.tm} T`, `unfolding ${open}`, `${name}-${i} = by_type (${name}-Law ${f.tm})`, ...types.map(t => `  (${line(f, t)})`)]),
    `pub ${name} : (F T : IntType) → ${name}-Law F T`, `${name} = by_type (λ F. (T : IntType) → ${name}-Law F T) ${types.map((_, i) => `${name}-${i}`).join(" ")}`].map(l => ind + l).join("\n");

export const typesText = `-- Written by \`families.ts\`: what \`typeof\`, \`isa\`, \`convert\`, \`T(x)\`, \`Integer(x)\`, \`typeassert\`, \`Core.sizeof\` and \`rem(x, 2)\` give for integers of the ten types.
from Prim.Native.Nat use ℕ, ◌%◌, ◌^◌
from std.Bool use Bool, false, true
from std.List use List, [], ◌∷◌
from std.Option use none, some
from std.Path use ap, refl, ◌∙◌
from text.TextBytes use bytes
from RattleIntegers.Integer use ℤ, pos
from Rattle.base.specs use bool, divide_error, fixed, i128k, i16k, i32k, i8k, inexact_to, int, u128k, u16k, u32k, u64k, u8k
from Rattle.eval.specs.Code use Code
from Rattle.eval.specs.Process use Process
from Rattle.eval.specs.Store use Version
from Rattle.facts.specs.Lemmas.State use done, stop
from Rattle.ir.specs use core, global, literal
use Rattle.eval.specs.Builtins as bl
use Rattle.lower.specs.Lemmas.Calls as cl
use Rattle.lower.specs.Lemmas.Drive as dr
from Rattle.lower.specs.Lemmas.Opened use parsing, running
use Rattle.prelude_laws.specs.Lemmas.Builtins as bu
use Rattle.prelude_laws.specs.Lemmas.Conversions as cv
from Rattle.prelude_laws.specs.Lemmas.Families use bs0, w0
from Rattle.prelude_laws.specs.Lemmas.Integers use In, IntType, by_type, int64, num, sized
use Rattle.prelude_laws.specs.Lemmas.Operators as op
use Rattle.prelude_laws.specs.Lemmas.Warm as wm

-- **\`typeof(x)\`** is x's type.
${each("typeof-is", "(x : ℤ) → ", `cl.Calls ${P} wm.warm (literal op.typeof_f) (num T x ∷ []) (op.ty T) 0 0`, t => `λ x. ${answered("literal op.typeof_f", `num ${t.tm} x ∷ []`, "typeof", `op.ty ${t.tm}`)}`)}

-- **\`x::T\`** of an x of the type T is x.
${each("asserted", "(x : ℤ) → ", `cl.Calls ${P} wm.warm (global core (bytes "typeassert")) (num T x ∷ op.ty T ∷ []) (num T x) 0 0`, t => `λ x. ${answered('global core (bytes "typeassert")', `num ${t.tm} x ∷ op.ty ${t.tm} ∷ []`, "typeassert", `num ${t.tm} x`)}`)}

-- **\`Core.sizeof(x)\`** is the number of bytes of x's type.
${each("bytes-of", "(x : ℤ) → ", `cl.Calls ${P} wm.warm (literal op.sizeof_f) (num T x ∷ []) (num int64 (pos (cv.bytes_in T))) 0 0`, t => `λ x. ${answered("literal op.sizeof_f", `num ${t.tm} x ∷ []`, "sizeof", `num int64 (pos ${t.bits / 8})`)}`)}

-- **\`isa(x, T)\`** of an x of the type F: whether F is T.
${pairs("isa-is", "(x : ℤ) → ", `cl.Calls ${P} wm.warm (literal op.isa_f) (num F x ∷ op.ty T ∷ []) (bool (cv.same_type F T)) 0 0`, (f, t) => `λ x. ${answered("literal op.isa_f", `num ${f.tm} x ∷ op.ty ${t.tm} ∷ []`, "isa", `bool ${f === t}`)}`, "running parsing")}

-- **\`convert(T, x)\`** of an x of the type F that T has too: x, in the type T.
${pairs("convert-is", "(x : ℤ) → In F x → In T x → ", `cl.Calls ${P} wm.warm (literal op.convert_f) (op.ty T ∷ num F x ∷ []) (num T x) 0 0`, (f, t) => `λ x a b. ${answered("literal op.convert_f", `op.ty ${t.tm} ∷ num ${f.tm} x ∷ []`, "convert", `num ${t.tm} x`, f === t ? "" : word(f, t, "wm.warm"))}`, "running parsing")}

-- **\`Integer(x)\`** is x.
${each("integer", "(x : ℤ) → ", `cl.Calls ${P} wm.warm (literal op.integer_t) (num T x ∷ []) (num T x) 0 0`, () => "λ x. cl.ready-calls (λ fr fl. dr.same-path dr.same)")}

mod _ (bs : List Code) (w : Version) (p : Process) where
  -- **\`T(x)\`** of an x of the type F that T has too: x, in the type T. In every process.
${pairs("made", "(x : ℤ) → In F x → In T x → ", "cl.Calls bs w p p (literal (op.ty T)) (num F x ∷ []) (num T x) 0 0", (f, t) => `λ x a b. ${operator(`literal (op.ty ${t.tm})`, `num ${f.tm} x ∷ []`, t.name, `num ${t.tm} x`, f === t && !t.k ? "refl" : `(${word(f, t, "p", true)})`)}`, "running", "  ")}

  -- **\`rem(x, 2)\`**: what is left of x after halving, with x's sign.
${each("rem-two", "(x : ℤ) → In T x → ", "cl.Calls bs w p p (literal bu.remainder) (num T x ∷ num int64 (pos 2) ∷ []) (num (cv.with_int T) (cv.rest x)) 0 0", t => `λ x a. ${operator("literal bu.remainder", `num ${t.tm} x ∷ num int64 (pos 2) ∷ []`, "rem", `num ${t.bits >= 64 ? t.tm : t.signed ? "int64" : "(sized u64k)"} (cv.rest x)`, (!t.k ? `(ap (λ q. (done (int q), cl.hush p)) (cv.rest-int x a))` : `(ap (λ q. (elim q [ none ↦ stop divide_error | some r ↦ done (${t.bits <= 64 && t.signed ? "int" : `fixed ${t.bits > 64 ? t.k : "u64k"}`} (r % 2 ^ ${Math.max(t.bits,64)})) ], cl.hush p)) (cv.rest-is ${t.tm} x a) ∙ ap (λ q. (done (${t.bits <= 64 && t.signed ? "int" : `fixed ${t.bits > 64 ? t.k : "u64k"}`} q), cl.hush p)) (cv.again ${Math.max(t.bits,64)} omega (cv.rest x)))`))}`, "running", "1", "  ")}
`;
