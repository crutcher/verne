// families.ts: laws of Base's methods over all of Julia's integer types, each stated and proved by this script (#4423).
import { type Code, type Kind, type Law, Cannot, idOf, valueOf } from "../lib/families/evaluate";
import { type Made, head, join, make } from "../lib/families/generate";
import { operatorsText } from "../lib/families/operators";
import { files } from "../lib/families/table";
import { warmText } from "../lib/families/warm";
import { juliaText } from "../lib/families/julia";
import { readCodes, stored } from "../lib/families/codes";
import { type Failed, tableText } from "../lib/families/rows";
import { type Placed, inFile, inProgram, joinedInProgram, programHead } from "../lib/families/programs";
import { castsText } from "../lib/families/casts";
import { cores } from "../lib/families/terms";
import { typesText } from "../lib/families/types";

const lemmas = new URL("../../../crates/verne/prelude_laws/lemmas/", import.meta.url).pathname;
if (process.argv[2] === "codes") { await readCodes(); process.argv.splice(2, 1); }
const codes = await stored();
const filter = process.argv[2] ? new RegExp(process.argv[2]) : undefined;
const laws: Law[] = [], joined: Law[] = [], made: Made[] = [], failed: Failed[] = [], placed: Placed[] = [], unplaced: Failed[] = [];
const texts: { name: string; text: string }[] = [], programs: { name: string; text: string }[] = [];
const inPrograms = (m: { f: string; args: Kind[] }, parts: string[], make: () => { text: string; placed: Placed }) => {
  try { const r = make(); placed.push(r.placed); parts.push(r.text); }
  catch (e) { if (!(e instanceof Cannot)) throw e; unplaced.push({ f: m.f, args: m.args, kind: e.kind, what: e.what }); }
};
for (const file of files) {
  const parts: string[] = [], running: string[] = [], from = new Set<string>();
  for (const m of file.methods) {
    try {
      if (m.join) { const j = join(m, laws, file.name); laws.push(j.law); joined.push(j.law); parts.push(j.text); inPrograms(m, running, () => joinedInProgram(j.law, placed)); continue; }
      const r = make(m, codes, laws, file.name);
      laws.push(r.law); made.push(r); parts.push(r.text); inPrograms(m, running, () => inProgram(r, placed, file.name));
      for (const o of ["FamilyCasts", "FamilyTypes", ...texts.map(t => t.name)]) if (r.text.includes(o + ".")) from.add(o);
    } catch (e) {
      if (!(e instanceof Cannot)) throw e;
      failed.push({ f: m.f, args: m.args, kind: e.kind, what: e.what });
    }
  }
  texts.push({ name: file.name, text: `${head(file.words, [...from])}\n${parts.join("\n\n")}\n` });
  const body = running.join("\n\n");
  if (running.length) programs.push({ name: inFile(file.name), text: `${programHead(file.name, file.words, programs.map(t => t.name).filter(n => body.includes(n + ".")))}\n${body}\n` });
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
for (const [f, v] of Object.entries(cores)) {
  const n = f.slice(5), args = `(literal op.getglobal_f) (op.core_v ∷ symbol (bytes "${n}") ∷ [])`;
  if (all.includes("nm.core_" + n)) names.push(`pub core_${n} : cl.Calls bs0 w0 wm.warm wm.warm ${args} ${v} 0 0`, "unfolding parsing running", `core_${n} = bu.answered bs0 w0 wm.warm ${args} (bytes "getglobal") ${v} (λ m. dr.same) (dr.same-path dr.same)`);
}
for (const [law, args, yes, no] of [["core_missing_or", ["op.missing_v", "bool c"], "op.missing_v", "bool c"], ["core_or_missing", ["bool c", "op.missing_v"], "bool c", "op.missing_v"]] as const)
  if (all.includes("nm." + law)) {
    const line = (b: string) => `${law} ${b} c = cl.ready-calls (λ fr fl. dr.same-path dr.same)`;
    names.push(`pub ${law} : (b c : Bool) → cl.Calls bs0 w0 wm.warm wm.warm (literal op.choice) (bool b ∷ ${args.join(" ∷ ")} ∷ []) (cond b (${yes}) (${no})) 0 0`, "unfolding parsing running", line("true"), line("false"));
  }
const namesText = `-- Written by \`families.ts\`: what the names that the families' laws read stand for in the prelude.
from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from std.Path use refl, ◌≡◌
from text.TextBytes use bytes
from RattleIntegers.Integer use ℤ
from std.Bool use Bool, cond, false, true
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
if (process.argv[2] === "julia") { console.log(juliaText(laws)); process.exit(0); }
const table = tableText(made, joined, failed, { e: 8 }, placed.map(p => p.law), unplaced);
if (!filter) {
  await Bun.write(lemmas + "../LAWS.md", table.text);
  await Bun.write(lemmas + "FamilyNames.antt", namesText);
  await Bun.write(lemmas + "Operators.antt", operatorsText);
  await Bun.write(lemmas + "FamilyCasts.antt", castsText);
  await Bun.write(lemmas + "FamilyTypes.antt", typesText);
  await Bun.write(lemmas + "Warm.antt", warmText(made.map(r => r.law.m)));
  for (const t of [...texts, ...programs]) await Bun.write(`${lemmas}${t.name}.antt`, t.text);
}
console.log(`${table.laws} laws, ${new Set(made.map(r => r.law.m.f)).add("%").size} functions, ${failed.length} not done; ${placed.length} in programs`);
for (const f of unplaced) console.log(`  not in programs: ${f.f}(${f.args.join(", ")}): ${f.kind}: ${f.what}`);
for (const f of failed) console.log(`  ${f.f}(${f.args.join(", ")}): ${f.kind}: ${f.what}`);
export type { Kind };
