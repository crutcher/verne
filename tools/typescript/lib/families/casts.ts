// Writes lemmas/FamilyCasts.antt: `x % T` for every pair of integer types, one theorem over a hundred methods of int.jl.
import type { Code } from "./evaluate";

export const types = [["int64", 64, true, "Int64"], ["sized u8k", 8, false, "UInt8"], ["sized i8k", 8, true, "Int8"], ["sized u16k", 16, false, "UInt16"], ["sized i16k", 16, true, "Int16"], ["sized u32k", 32, false, "UInt32"], ["sized i32k", 32, true, "Int32"], ["sized u64k", 64, false, "UInt64"], ["sized i128k", 128, true, "Int128"], ["sized u128k", 128, false, "UInt128"]] as const;
type T = (typeof types)[number];
const tm = (t: T) => (t[0] === "int64" ? "int64" : `(${t[0]})`), short = (t: T) => `${t[2] ? "i" : "u"}${t[1]}`;
const val = (t: T) => (t[0] === "int64" ? "int" : `fixed ${t[0].split(" ")[1]}`);
const how = (f: T, t: T) => (f[1] > t[1] ? "trunc_int" : f[1] === t[1] ? "bitcast" : f[2] ? "sext_int" : "convert");
const out = (t: T, proof: string) => `ap (λ z. (done (${val(t)} z), cl.hush wm.warm)) (${proof})`;

/** What the builtin gives for `(T, x)`, by how the word of `x` is changed. */
function cast(f: T, t: T): string[] {
  const o = how(f, t), n = `cast_${short(f)}_${short(t)}`, F = tm(f), G = tm(t);
  const args = `(op.ty ${G} ∷ num ${F} x ∷ [])`, is = `cl.Calls bs0 w0 wm.warm wm.warm (literal ${o === "convert" ? "op.convert_f" : `(op.intrinsic (bytes "${o}"))`}) ${args} (num ${G} x) 0 0`;
  const head = [`${n} : (x : ℤ) → In ${F} x → ${is}`, "unfolding running parsing"];
  const intrinsic = (b: string, p: string) => `bu.${b} bs0 w0 wm.warm (literal (op.intrinsic (bytes "${o}"))) ${args} (bytes "Core.Intrinsics.${o}") (num ${G} x) (λ m. dr.same) `;
  if (o === "trunc_int") return [...head, `${n} x a = ${intrinsic("operator", "")}dr.same refl (${out(t, `mod-mod (modulo x (2 ^ ${f[1]})) (2 ^ ${t[1]}) ∙ cut (2 ^ ${t[1]}) (2 ^ ${f[1] - t[1]}) omega omega x`)})`];
  if (o === "sext_int") return [...head, `${n} x a = ${intrinsic("operator", "")}dr.same refl (${out(t, `ap (λ z. z % 2 ^ ${t[1]}) (grown ${f[1]} ${t[1]} refl omega omega x a) ∙ ig.kept ${t[1]} refl omega x`)})`];
  const moved = out(t, `ig.kept ${t[1]} refl omega x`);
  if (o === "bitcast" && f[1] === 64) return [...head, `${n} x a = cl.ready-calls (λ fr fl. dr.same-path dr.same ∙ ap (λ z. (done (ready (${val(t)} z)), cl.stood w0 wm.warm fr fl)) (ig.kept ${t[1]} refl omega x))`];
  if (o === "bitcast") return [...head, `${n} x a = ${intrinsic("answered", "")}(dr.same-path dr.same ∙ ${moved})`];
  const top = t[2] ? t[1] - 1 : t[1];
  return [
    `${n}_word : (w : ℕ) → w < 2 ^ ${f[1]} → run_builtin w0 (bytes "convert") (op.ty ${G} ∷ ${val(f)} w ∷ []) (cl.hush wm.warm) ≡ (done (${val(t)} (w % 2 ^ ${t[1]} % 2 ^ ${t[1]})), cl.hush wm.warm)`, "unfolding running parsing",
    `${n}_word w h = dr.same-path dr.same ∙ ap (λ b. (elim (cond b (some (w % 2 ^ ${t[1]} % 2 ^ ${t[1]})) none) [ none ↦ stop (inexact_to (bytes "trunc") (bytes "${t[3]}") (${val(f)} w)) | some u ↦ done (${val(t)} u) ], cl.hush wm.warm)) (under w (2 ^ ${top}) omega)`,
    ...head, `${n} (pos m) a = bu.answered bs0 w0 wm.warm (literal op.convert_f) (op.ty ${G} ∷ num ${F} (pos m) ∷ []) (bytes "convert") (num ${G} (pos m)) (λ m. dr.same) (${n}_word (m % 2 ^ ${f[1]}) (mod-lt m omega) ∙ ${out(t, `mod-mod (m % 2 ^ ${f[1]}) (2 ^ ${t[1]}) ∙ ap (λ z. z % 2 ^ ${t[1]}) (mod-eq_of_lt a)`)})`,
    `${n} (negsuc m) a = absurd a`,
  ];
}

const pairs = types.flatMap(f => types.map(t => [f, t] as const)).filter(([f, t]) => f !== t);
const enters = (f: T, t: T) => {
  const n = `${short(f)}_${short(t)}`, F = tm(f), G = tm(t), args = (v: string) => `(num ${F} ${v} ∷ op.ty ${G} ∷ [])`, same = f === t;
  const code = same ? `same_code (un_${n} fm.slot_name) site_${n}` : `cast_code (bytes "${how(f, t)}") (bytes "${t[3]}") (un_${n} fm.slot_name) site_${n}`;
  const found = `let c : Code = cl.body bs0 w0 wm.warm (literal bu.remainder) ${args("(pos 1)")} in`;
  return [
    `n_${n} : ℕ`, "unfolding running parsing", `n_${n} = cl.number bs0 w0 wm.warm (literal bu.remainder) ${args("(pos 1)")}`,
    `site_${n} : Option ℕ`, "unfolding running parsing", `site_${n} = ${found} c.site`,
    `un_${n} : (List (List ℕ) → ℕ → List ℕ) → ℕ → List ℕ`, "unfolding running parsing", `un_${n} name = ${found} name c.slotnames`,
    `enters_${n} : (x : ℤ) → cl.Enters_with (${same ? `some (op.ty ${G}) ∷ ` : ""}[]) bs0 w0 wm.warm wm.warm (literal bu.remainder) ${args("x")} n_${n} (${code}) bu.remainder`,
    `unfolding running parsing n_${n} site_${n} un_${n} fm.slot_name`, `enters_${n} x = record { is_body = refl; enters = λ fr fl. dr.same-path dr.same }`,
    `rem_${n} : (x : ℤ) → In ${F} x → cl.Calls bs0 w0 wm.warm wm.warm (literal bu.remainder) ${args("x")} (num ${G} x) 1 8`,
    same ? `rem_${n} x a = cl.more 1 8 omega omega (cl.enters-calls (enters_${n} x) (same-body bs0 w0 wm.warm ${G} x (un_${n} fm.slot_name) site_${n} n_${n} bu.remainder))`
      : `rem_${n} x a = cl.enters-calls (enters_${n} x) (cast-body bs0 w0 wm.warm ${F} ${G} x (bytes "${how(f, t)}") (bytes "${t[3]}") ${how(f, t) === "convert" ? "op.convert_f" : `(op.intrinsic (bytes "${how(f, t)}"))`} (record { how_is = ${how(f, t)}_at; type_is = ${t[3]}_at; does = cast_${n} x a }) (un_${n} fm.slot_name) site_${n} n_${n} bu.remainder)`,
  ];
};
/** The functions that the method can call, one for each pair of types: the record `cast_needs` has one of them, by its name and its law, and the name of `T`. */
export const castCalls = [...new Set(pairs.map(([f, t]) => how(f, t)))];

export const castsText = `-- Written by \`families.ts\`: \`x % T\`, which takes an integer to another integer type.
from Prim.Native.Nat use ℕ, suc, ◌/◌, ◌%◌, ◌+◌, ◌-◌, ◌*◌, ◌<◌, ◌≤◌, ◌^◌
from native.Bool use ltb
from native.Nat use mod-eq_of_lt, mod-lt, mod-mod
from std.Bool use Bool, cond, true
from std.List use List, [], ◌∷◌
from std.Option use Option, none, some
from std.Path use ap, refl, ◌∙◌, ◌≡◌
from text.TextBytes use bytes
from RattleIntegers.Integer use ℤ, modulo, negsuc, pos
from Rattle.base.specs use Value, fixed, i128k, i16k, i32k, i8k, inexact_to, int, ok, u128k, u16k, u32k, u64k, u8k
from Rattle.facts.specs.Lemmas.State use done, stop
from Rattle.ir.specs use base, global, literal, slot, ssa
from Rattle.eval.specs.Code use Code
from Rattle.eval.specs.EvalIr use Answers, TraceEntry, read_in, ready
from Rattle.eval.specs.Process use Process
from Rattle.eval.specs.Reflect use run_builtin
from Rattle.eval.specs.Store use Version
use Rattle.lower.specs.Lemmas.Calls as cl
use Rattle.lower.specs.Lemmas.Drive as dr
from Rattle.lower.specs.Lemmas.Opened use parsing, running
use Rattle.lower.specs.Lemmas.Rounds as rd
use Rattle.prelude_laws.specs.Lemmas.Builtins as bu
use Rattle.prelude_laws.specs.Lemmas.Families as fm
from Rattle.prelude_laws.specs.Lemmas.Families use bs0, w0
from Rattle.prelude_laws.specs.Lemmas.Integers use In, IntType, by_type, cut, grown, int64, num, sized, under
use Rattle.prelude_laws.specs.Lemmas.Integers as ig
use Rattle.prelude_laws.specs.Lemmas.Operators as op
use Rattle.prelude_laws.specs.Lemmas.Program as pg
use Rattle.prelude_laws.specs.Lemmas.Straight as st
use Rattle.prelude_laws.specs.Lemmas.Warm as wm

-- The two forms that the hundred methods' lowered code has: to another type by an intrinsic or \`convert\`, and to its own type.
abbrev pub cast_code : List ℕ → List ℕ → (ℕ → List ℕ) → Option ℕ → Code
cast_code o t un = fm.coded 3 (bytes "#self#" ∷ bytes "x" ∷ un 2 ∷ []) (
  fm.has (global base o) ∷
  fm.has (global base t) ∷
  fm.has (slot 2) ∷
  fm.calls (ssa 1 ∷ ssa 2 ∷ ssa 3 ∷ []) ∷
  fm.gives (ssa 4) ∷
  [])
abbrev pub same_code : (ℕ → List ℕ) → Option ℕ → Code
same_code un = fm.coded 3 (bytes "#self#" ∷ bytes "x" ∷ un 2 ∷ []) (fm.has (slot 2) ∷ fm.gives (ssa 1) ∷ [])
mod _ (bs : List Code) (w : Version) (p : Process) where
  pub record cast_needs (F T : IntType) (x : ℤ) (o t : List ℕ) (f : Value) : Type 1 where
    pub how_is : read_in base w o (cl.hush p) ≡ ok f
    pub type_is : read_in base w t (cl.hush p) ≡ ok (op.ty T)
    pub does : cl.Calls bs w p p (literal f) (op.ty T ∷ num F x ∷ []) (num T x) 0 0
  mod _ (F T : IntType) (x : ℤ) (o t : List ℕ) (f : Value) (N : cast_needs F T x o t f) (un : ℕ → List ℕ) (at : Option ℕ) (n : ℕ) (fv : Value) where
    abbrev cast-by : dr.Script
    cast-by = dr.reads f (dr.reads (op.ty T) (dr.go 1 (dr.says (num T x) (cl.hush p) dr.finish)))
    mod _ {S : Type 0} (fa : Answers S) (σ : S) (fl : List TraceEntry) (d k : ℕ) (dl : 0 ≤ d) (kl : 0 ≤ k) where
      cast-runs : (dr.drive fa (some bs) cast-by d (cast_code o t un at) (rd.pad 8 k) 1 (cl.start_with [] w p n (cast_code o t un at) fv (num F x ∷ op.ty T ∷ []) fl, σ)).0
      unfolding running
      cast-runs = (N.how_is, (N.type_is, (cl.at-value N.does S fa σ (cast_code o t un at) (ssa 1) (ssa 2 ∷ ssa 3 ∷ []) _ d (rd.pad 4 k) refl omega omega refl refl refl refl, tt)))
      cast-leaves : pg.Leaves_as (num T x) (λ r. cl.hush p) (cl.start_with [] w p n (cast_code o t un at) fv (num F x ∷ op.ty T ∷ []) fl, σ) (dr.drive fa (some bs) cast-by d (cast_code o t un at) (rd.pad 8 k) 1 (cl.start_with [] w p n (cast_code o t un at) fv (num F x ∷ op.ty T ∷ []) fl, σ)).1
      unfolding running
      cast-leaves = (refl, refl, dr.same, dr.same)
    pub cast-body : cl.Body_with [] bs w p p n (cast_code o t un at) fv (num F x ∷ op.ty T ∷ []) (num T x) 0 8
    cast-body = st.straight_with bs w p p n (cast_code o t un at) fv (num F x ∷ op.ty T ∷ []) (num T x) 0 8 0 [] cast-by (λ S fa σ fl d k dl kl. (cast-runs fa σ fl d k dl kl, cast-leaves fa σ fl d k dl kl))
  mod _ (T : IntType) (x : ℤ) (un : ℕ → List ℕ) (at : Option ℕ) (n : ℕ) (fv : Value) where
    abbrev same-by : dr.Script
    same-by = dr.go 1 dr.finish
    mod _ {S : Type 0} (fa : Answers S) (σ : S) (fl : List TraceEntry) (d k : ℕ) (dl : 0 ≤ d) (kl : 0 ≤ k) where
      same-runs : (dr.drive fa (some bs) same-by d (same_code un at) (rd.pad 5 k) 1 (cl.start_with (some (op.ty T) ∷ []) w p n (same_code un at) fv (num T x ∷ op.ty T ∷ []) fl, σ)).0
      unfolding running
      same-runs = tt
      same-leaves : pg.Leaves_as (num T x) (λ r. cl.hush p) (cl.start_with (some (op.ty T) ∷ []) w p n (same_code un at) fv (num T x ∷ op.ty T ∷ []) fl, σ) (dr.drive fa (some bs) same-by d (same_code un at) (rd.pad 5 k) 1 (cl.start_with (some (op.ty T) ∷ []) w p n (same_code un at) fv (num T x ∷ op.ty T ∷ []) fl, σ)).1
      unfolding running
      same-leaves = (refl, refl, dr.same, dr.same)
    pub same-body : cl.Body_with (some (op.ty T) ∷ []) bs w p p n (same_code un at) fv (num T x ∷ op.ty T ∷ []) (num T x) 0 5
    same-body = st.straight_with bs w p p n (same_code un at) fv (num T x ∷ op.ty T ∷ []) (num T x) 0 5 0 (some (op.ty T) ∷ []) same-by (λ S fa σ fl d k dl kl. (same-runs fa σ fl d k dl kl, same-leaves fa σ fl d k dl kl))

-- What the names of the code stand for in the prelude.
${["sext_int", "trunc_int", "bitcast", "convert"].flatMap(o => [`${o}_at : read_in base w0 (bytes "${o}") (cl.hush wm.warm) ≡ ok ${o === "convert" ? "op.convert_f" : `(op.intrinsic (bytes "${o}"))`}`, "unfolding running parsing", `${o}_at = refl`]).join("\n")}
${types.flatMap(t => [`${t[3]}_at : read_in base w0 (bytes "${t[3]}") (cl.hush wm.warm) ≡ ok (op.ty ${tm(t)})`, "unfolding running parsing", `${t[3]}_at = refl`]).join("\n")}

-- What the intrinsic, or \`convert\`, gives for each pair of two types.
${pairs.flatMap(([f, t]) => cast(f, t)).join("\n")}

-- The method that each pair of types enters.
${types.flatMap(f => types.map(t => enters(f, t).join("\n"))).join("\n")}

abbrev Casts : IntType → IntType → Type 1
Casts F T = (x : ℤ) → In F x → cl.Calls bs0 w0 wm.warm wm.warm (literal bu.remainder) (num F x ∷ op.ty T ∷ []) (num T x) 1 8
${types.map(f => `from_${short(f)} : (T : IntType) → Casts ${tm(f)} T\nfrom_${short(f)} = by_type (Casts ${tm(f)}) ${types.map(t => `rem_${short(f)}_${short(t)}`).join(" ")}`).join("\n")}
-- **\`x % T\`**, for an integer \`x\` of any type \`F\` and any integer type \`T\`: x, wrapped to T.
pub cast : (F : IntType) → (T : IntType) → (x : ℤ) → In F x → cl.Calls bs0 w0 wm.warm wm.warm (literal bu.remainder) (num F x ∷ op.ty T ∷ []) (num T x) 1 8
cast = by_type (λ F. (T : IntType) → Casts F T) ${types.map(t => `from_${short(t)}`).join(" ")}
`;
