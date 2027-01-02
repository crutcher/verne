// families.ts: laws of Base's methods over all of Julia's integer types, each stated and proved by this script (#4423).
import codes from "./codes.json";
import { type Code, type Kind, type Law, Cannot, idOf, valueOf } from "./evaluate";
import { type Made, head, join, make } from "./generate";
import { operatorsText } from "./operators";
import { files } from "./table";
import { warmText } from "./warm";
import { castsText } from "./casts";

const lemmas = new URL("../../../../crates/verne/prelude_laws/lemmas/", import.meta.url).pathname;
const filter = process.argv[2] ? new RegExp(process.argv[2]) : undefined;
const laws: Law[] = [], made: Made[] = [], failed: { f: string; kind: string; what: string }[] = [];
const texts: { name: string; text: string }[] = [];
for (const file of files) {
  const parts: string[] = [], from = new Set<string>();
  for (const m of file.methods) {
    try {
      if (m.join) { const j = join(m, laws, file.name); laws.push(j.law); parts.push(j.text); continue; }
      const r = make(m, codes as Code[], laws, file.name);
      laws.push(r.law); made.push(r); parts.push(r.text);
      for (const o of ["FamilyCasts", ...texts.map(t => t.name)]) if (r.text.includes(o + ".")) from.add(o);
    } catch (e) {
      if (!(e instanceof Cannot)) throw e;
      failed.push({ f: `${m.f}(${m.args.join(", ")})`, kind: e.kind, what: e.what });
    }
  }
  texts.push({ name: file.name, text: `${head(file.words, [...from])}\n${parts.join("\n\n")}\n` });
}

// The names that the laws read in the prelude, and what each stands for there.
const named = new Map<string, string>();
for (const r of made) { named.set(idOf(r.code.f), r.code.f); for (const s of r.code.code) for (const w of s.split(" ")) if (/^\.\S/.test(w)) named.set(idOf(w.slice(1)), w.slice(1)); }
const all = texts.map(t => t.text).join("\n");
const names: string[] = [];
for (const [id, f] of named) {
  const b = valueOf(f);
  if (!b && all.includes(`nm.${id}_v`)) names.push(`unfoldable pub ${id}_v : Value`, `unfolding running parsing`, `${id}_v = cl.named_in w0 wm.warm base (bytes "${f}")`);
  if (all.includes(`nm.${id}_at`)) names.push(`pub ${id}_at : read_in base w0 (bytes "${f}") (cl.hush wm.warm) ≡ ok ${b ?? id + "_v"}`, `unfolding running parsing${b ? "" : ` ${id}_v`}`, `${id}_at = refl`);
}
if (all.includes("nm.is_int ")) names.push('pub is_int : (x : ℤ) → cl.Calls bs0 w0 wm.warm wm.warm (global core (bytes "typeassert")) (num int64 x ∷ op.ty int64 ∷ []) (num int64 x) 0 0', "unfolding parsing running", 'is_int x = bu.answered bs0 w0 wm.warm (global core (bytes "typeassert")) (num int64 x ∷ op.ty int64 ∷ []) (bytes "typeassert") (num int64 x) (λ m. dr.same) (dr.same-path dr.same)');
if (all.includes("nm.is_bool ")) names.push('pub is_bool : (x : Bool) → cl.Calls bs0 w0 wm.warm wm.warm (global core (bytes "typeassert")) (bool x ∷ op.bool_t ∷ []) (bool x) 0 0', "unfolding parsing running", 'is_bool x = bu.answered bs0 w0 wm.warm (global core (bytes "typeassert")) (bool x ∷ op.bool_t ∷ []) (bytes "typeassert") (bool x) (λ m. dr.same) (dr.same-path dr.same)');
if (all.includes("nm.core_ifelse")) names.push('pub core_ifelse : cl.Calls bs0 w0 wm.warm wm.warm (literal op.getglobal_f) (op.core_v ∷ symbol (bytes "ifelse") ∷ []) op.choice 0 0', "unfolding parsing running", 'core_ifelse = bu.answered bs0 w0 wm.warm (literal op.getglobal_f) (op.core_v ∷ symbol (bytes "ifelse") ∷ []) (bytes "getglobal") op.choice (λ m. dr.same) (dr.same-path dr.same)');
const namesText = `-- Written by \`families.ts\`: what the names that the families' laws read stand for in the prelude.
from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from std.Path use refl, ◌≡◌
from text.TextBytes use bytes
from RattleIntegers.Integer use ℤ
from std.Bool use Bool
from Rattle.base.specs use Value, bool, ok, symbol
from Rattle.ir.specs use base, core, global, literal
from Rattle.eval.specs.EvalIr use read_in
use Rattle.lower.specs.Lemmas.Calls as cl
use Rattle.lower.specs.Lemmas.Drive as dr
from Rattle.lower.specs.Lemmas.Opened use parsing, running
use Rattle.prelude_laws.specs.Lemmas.Builtins as bu
from Rattle.prelude_laws.specs.Lemmas.Families use bs0, w0
from Rattle.prelude_laws.specs.Lemmas.Integers use IntType, by_type, int64, num
use Rattle.prelude_laws.specs.Lemmas.Operators as op
use Rattle.prelude_laws.specs.Lemmas.Warm as wm

${names.join("\n")}
`;
if (!filter) {
  await Bun.write(lemmas + "FamilyNames.antt", namesText);
  await Bun.write(lemmas + "Operators.antt", operatorsText);
  await Bun.write(lemmas + "FamilyCasts.antt", castsText);
  await Bun.write(lemmas + "Warm.antt", warmText(made.map(r => r.law.m)));
  for (const t of texts) await Bun.write(`${lemmas}${t.name}.antt`, t.text);
}
console.log(`${made.length} laws, ${new Set(made.map(r => r.law.m.f)).size} functions, ${failed.length} not done`);
for (const f of failed) console.log(`  ${f.f}: ${f.kind}: ${f.what}`);
export type { Kind };
