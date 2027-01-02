// From a method's lowered code to its law: the statement over all integers of the family's types, and the proof.
import { type Code, type Kind, type Law, type Method, type Run, Cannot, constant, fitting, halves, idOf, inHalf, onlyA, operand, params, run, statement, symbol, valueOf } from "./evaluate";
import { type V, vA, vW } from "./terms";

const bytesOf = (s: string) => (/^[ -~]*$/.test(s) ? `bytes "${s}"` : `(${[...s].map(c => c.charCodeAt(0)).join(" ∷ ")} ∷ [])`);
const list = (xs: string[]) => `(${xs.concat("[]").join(" ∷ ")})`;
const binderType: Record<Kind, string> = { T: "ℤ", int64: "ℤ", bool: "Bool", chr: "ℕ", type: "", missing: "", core: "", ifelse: "", sizeof: "" };
const sample: Record<Kind, string> = { T: "TWO", int64: "num int64 (pos 1)", bool: "bool true", chr: "chr 0", type: "op.ty int64", missing: "op.missing_v", core: "op.core_v", ifelse: '(symbol (bytes "ifelse"))', sizeof: '(symbol (bytes "sizeof"))' };

/** The codes' letters for a kind: `i`, `s` and `u` are all of the family. */
export function codeFor(codes: Code[], m: Method): Code {
  const fam = m.only === "unsigned" ? ["u"] : m.only === "int64" ? ["i"] : ["s", "i", "u"];
  const letters: Record<Kind, string[]> = { type: ["ti"], T: m.only === "unsigned" ? ["u"] : ["s", "i", "u"], int64: ["i"], bool: ["b"], chr: ["c"], missing: ["m"], core: ["core"], ifelse: ["sym"], sizeof: ["sym"] };
  // A method of two numbers of any types has one code: where the mixed pair isn't in the file, that of an equal pair is tried, and the proof decides.
  for (const l of [...fam, "same"]) {
    const want = m.args.map(k => (l === "same" && (k === "T" || k === "int64") ? "s" : k === "T" ? l : k === "type" ? "t" + l : letters[k][0]!)).join(" ");
    const c = codes.find(c => c.f === m.f && c.args === want); if (c) return c;
  }
  throw new Cannot("no lowered code", `${m.f}(${m.args.join(", ")})`);
}
export interface Made { law: Law; text: string; run: Run; code: Code }

const text = (m: Method, nice: V) => `-- **\`${m.f}(${m.args.map((k, i) => (constant(k) ? vW(symbol(k, "")) : params[i])).join(", ")})\`**: ${vW(nice)}.`;
/** One law from those of two halves of the types. */
export function join(m: Method, laws: Law[], file: string): { law: Law; text: string } {
  const found = halves.map(h => h.map(s => laws.find(l => l.m.f === m.f && l.m.only === s && l.m.args.join() === m.args.join())) as [Law?, Law?]);
  const [a, b] = found.find(([a, b]) => a && b) ?? found.find(([a, b]) => a || b) ?? [];
  if (!a || !b) throw new Cannot("one of the two halves is missing", a ? "the other of " + a.m.only : "the first");
  const d = Math.max(a.d, b.d), e = Math.max(a.e, b.e), names = params.slice(0, m.args.length), fits = [...new Set([...a.fits, ...b.fits])].sort();
  const hyp = (l: Law) => l.fits.map(n => " " + fitting(n, m).n).join("");
  const half = (l: Law) => `(λ s. cl.more ${d} ${e} omega omega (${l.m.id} T s ${names.join(" ")}${hyp(l)}))`;
  const args = `(${m.args.map((k, i) => vA(symbol(k, params[i]!))).concat("[]").join(" ∷ ")})`;
  const lines = [text(m, m.result!), `pub ${m.id} : (T : IntType) → (${names.join(" ")} : ℤ) → ${fits.map(n => fitting(n, m).t + " → ").join("")}cl.Calls bs0 w0 wm.warm wm.warm (literal ${valueOf(m.f) ?? `nm.${idOf(m.f)}_v`}) ${args} ${vA(m.result!)} ${d} ${e}`,
    `${m.id} T ${names.join(" ")}${fits.map(n => " " + fitting(n, m).n).join("")} = ${a.m.only === "signed" ? "ig.by_sign" : "cv.by_same"} T ${half(a)} ${half(b)}`];
  return { law: { m, result: m.result!, fits, d, e, file, names: [] }, text: lines.join("\n") };
}

/** Writes the law of `m`. `laws` are those that its callees may have. */
export function make(m: Method, codes: Code[], laws: Law[], file: string): Made {
  const c = codeFor(codes, m), r = run(m, c, laws, file);
  const nice = m.result ?? r.raw, same = JSON.stringify(nice) === JSON.stringify(r.raw);
  if (!same && !m.bridge) throw new Cannot("a nicer result without a proof", `${vW(r.raw)} for ${vW(nice)}`);
  const family = m.args.includes("T") || m.args.includes("type"), names = m.args.map((_, i) => params[i]!).filter((_, i) => !constant(m.args[i]!));
  const kinds = m.args.filter(k => !constant(k));
  for (const [i, n] of names.entries()) if (m.bridge && new RegExp(`\\b${"abc"[i]}\\b`).test(m.bridge) && !r.fits.includes(n)) r.fits.push(n);
  r.fits.sort();
  const hyp = r.fits.map(n => fitting(n, m));
  const only = family && m.only ? { n: "s", t: onlyA(m.only) } : undefined;
  const dom = (arrow: boolean) => {
    const g = [family ? "(T : IntType)" : "", only ? (arrow ? only.t : `(${only.n} : ${only.t})`) : "", ...kinds.map((k, i) => `(${names[i]} : ${binderType[k]})`), ...hyp.map(h => (arrow ? h.t : `(${h.n} : ${h.t})`))].filter(Boolean);
    return arrow ? g.map(x => x + " → ").join("") : g.join(" ");
  };
  const uses = [family ? "T" : "", only ? "s" : "", ...names, ...hyp.map(h => h.n)].filter(Boolean).join(" ");
  const id = m.id, procs = Array.from({ length: r.procs + 1 }, (_, i) => (i ? "p" + i : "p")), q = procs.at(-1)!;
  const sp = `(${c.sp.map((): string => (family ? "some (op.ty T)" : "some op.bool_t")).concat("[]").join(" ∷ ")})`;
  const args = `(${m.args.map((k, i) => vA(symbol(k, params[i]!))).concat("[]").join(" ∷ ")})`;
  const values = r.values.length ? ` (${r.values.join(" ")} : Value)` : "";
  const unused = c.slots.some(s => s.startsWith("\u00ff")); // a parameter without a name: its number in the file is read from the parsed prelude
  const code = unused ? `(${id}_code un at)` : `(${id}_code at)`, E = r.e, D = r.d;
  const params1 = `(bs : List Code) (w : Version) (${procs.join(" ")} : Process)${values}`, uses1 = `bs w ${procs.join(" ")}${r.values.length ? " " + r.values.join(" ") : ""}`;
  const needsB = `${family ? "(T : IntType) " : ""}${kinds.map((k, i) => `(${names[i]} : ${binderType[k]})`).join(" ")}`.trim(), needsU = [family ? "T" : "", ...names].filter(Boolean).join(" ");
  const has = r.needs.length > 0;
  const script = r.steps.reduceRight((rest, s) => s.s === "go" ? `(dr.go ${s.n} ${rest})` : s.s === "reads" ? `(dr.reads ${s.v} ${rest})` : s.s === "says" ? `(dr.says ${vA(s.v)} (cl.hush ${s.p}) ${rest})` : `(dr.pick ${s.b} ${rest})`, "dr.finish");
  const facts = r.steps.reduceRight((rest, s) => ("fact" in s ? `(${s.fact.replaceAll("CODE", code)},\n        ${rest})` : rest), "tt");
  const start = `(cl.start_with ${sp} w p n ${code} fv ${args} fl, σ)`;
  const drive = `(dr.drive fa (some bs) ${id}-by d ${code} (rd.pad ${r.N} k) 1 ${start})`;
  const t: string[] = [];
  t.push(text(m, nice));
  const cases = m.bridge === "cases"; if (cases) t.push(`${id}-same : (${names.join(" ")} : Bool) → ${vA(r.raw)} ≡ ${vA(nice)}`, ...[0, 1, 2, 3].map(i => `${id}-same ${i & 2 ? "true" : "false"} ${i & 1 ? "true" : "false"} = refl`));
  t.push(`abbrev pub ${id}_code : ${unused ? "(ℕ → List ℕ) → " : ""}Option ℕ → Code`, `${id}_code${unused ? " un" : ""} = fm.coded ${c.nargs} ${list(c.slots.map((s, i) => (s.startsWith("\u00ff") ? `un ${i}` : bytesOf(s))))} (\n  ${c.code.map(statement).concat("[]").join(" ∷\n  ")})`);
  t.push(`mod _ ${params1} where`);
  if (has) t.push(`  pub record ${id}_needs ${needsB} : Type 1 where`, ...r.needs.map(n => `    pub ${n.field} : ${n.type}`));
  const inner = [dom(false), has ? `(N : ${id}_needs ${needsU})` : "", unused ? "(un : ℕ → List ℕ)" : "", "(at : Option ℕ) (n : ℕ) (fv : Value)"].filter(Boolean).join(" ");
  const innerU = [uses, has ? "N" : "", "at n fv"].filter(Boolean).join(" ");
  t.push(`  mod _ ${inner} where`, `    abbrev ${id}-by : dr.Script`, `    ${id}-by = ${script}`);
  t.push(`    mod _ {S : Type 0} (fa : Answers S) (σ : S) (fl : List TraceEntry) (d k : ℕ) (dl : ${D} ≤ d) (kl : ${E} ≤ k) where`);
  t.push(`      ${id}-runs : ${drive}.0`, "      unfolding running", `      ${id}-runs = ${facts}`);
  t.push(`      ${id}-leaves : pg.Leaves_as ${vA(r.raw)} (λ r. cl.hush ${q}) ${start} ${drive}.1`, "      unfolding running", `      ${id}-leaves = (refl, refl, dr.same, dr.same)`);
  const straight = `st.straight_with bs w p ${q} n ${code} fv ${args} ${vA(r.raw)} ${D} ${r.N} ${E} ${sp} (${id}-by) (λ S fa σ fl d k dl kl. (${id}-runs fa σ fl d k dl kl, ${id}-leaves fa σ fl d k dl kl))`;
  const body = (v: string) => `cl.Body_with ${sp} bs w p ${q} n ${code} fv ${args} ${v} ${D} ${r.N + E}`;
  t.push(`    pub ${id}-body : ${body(vA(nice))}`, `    ${id}-body = ${same ? straight : `subst (λ v. ${body("v")}) (${cases ? `${id}-same ${names.join(" ")}` : m.bridge}) (${straight})`}`);
  const own = valueOf(m.f) ?? `nm.${idOf(m.f)}_v`, open = own.startsWith("nm.") ? " " + own : "";
  const F = m.named ? `(global base (bytes "${m.f}"))` : `(literal ${own})`;
  const two = (x: string) => x.replaceAll("TWO", m.only === "unsigned" || m.only === "sized" ? "num (sized u8k) (pos 1)" : "num int64 (pos 1)");
  const at = `bs0 w0 wm.warm ${F} (${two(m.args.map(k => sample[k]).concat("[]").join(" ∷ "))})`;
  t.push(`unfoldable pub ${id}_n : ℕ`, `unfolding running${open}`, `${id}_n = cl.number ${at}`);
  t.push(`unfoldable pub ${id}_site : Option ℕ`, `unfolding running${open}`, `${id}_site = let c : Code = cl.body ${at} in c.site`);
  if (unused) t.push(`unfoldable pub ${id}_un : ℕ → List ℕ`, `unfolding running${open}`, `${id}_un = let c : Code = cl.body ${at} in fm.slot_name c.slotnames`);
  const spelt = `(${id}_code${unused ? ` ${id}_un` : ""} ${id}_site)`, un = unused ? ` ${id}_un fm.slot_name` : "";
  const enters = `cl.Enters_with ${sp} bs0 w0 wm.warm wm.warm ${F} ${args} ${id}_n ${spelt} ${own}`;
  const binds = names.length ? `(${kinds.map((k, i) => `(${names[i]} : ${binderType[k]})`).join(" → ")} → ` : "(";
  const proof = `record { is_body = refl; enters = λ fr fl. dr.same-path dr.same }`, lam = (pre: string[]) => (pre.length + names.length ? `λ ${[...pre, ...names].join(" ")}. ` : "");
  const unfold = `unfolding running ${id}_n ${id}_site${un}${open}`;
  if (family) {
    t.push(`abbrev ${id}-Enters : IntType → Type 0`, `${id}-Enters T = ${only ? only.t + " → " : ""}${binds}${enters})`);
    t.push(`${id}-enters : (T : IntType) → ${id}-Enters T`, unfold, `${id}-enters = by_type ${id}-Enters`);
    const no = m.only === "signed" || m.only === "int64" ? "λ e. op.cc_no e" : "λ e. op.cc_yes e";
    t.push(...Array.from({ length: 10 }, (_, i) => `  (${!m.only ? lam([]) + proof : inHalf(m.only, i) ? lam(["e"]) + proof : no})`));
  } else t.push(`${id}-enters : ${binds}${enters})`, unfold, `${id}-enters = ${lam([])}${proof}`);
  const law: Law = { m, result: nice, fits: r.fits, d: D + 1, e: r.N + E, file, names: r.values };
  t.push(`pub ${id} : ${dom(true)}cl.Calls bs0 w0 wm.warm wm.warm ${F} ${args} ${vA(nice)} ${law.d} ${law.e}`);
  const atWarm = `bs0 w0 ${procs.map(() => "wm.warm").join(" ")}${r.values.map(v => ` nm.${v}_v`).join("")}`;
  const needs = has ? ` (record { ${r.needs.map(n => `${n.field} = ${n.at}`).join("; ")} })` : "";
  t.push(`${id}${uses ? " " + uses : ""} = cl.enters-calls (${id}-enters${family ? " T" : ""}${only ? " s" : ""}${names.map(n => " " + n).join("")}) (${id}-body ${atWarm}${uses ? " " + uses : ""}${needs}${unused ? ` ${id}_un` : ""} ${id}_site ${id}_n ${own})`);
  void uses1; void innerU; void operand;
  return { law, text: t.join("\n"), run: r, code: c };
}

export const head = (words: string, others: string[]) => `-- Written by \`families.ts\`: ${words}
from Prim.Native.Nat use ℕ, suc, ◌+◌, ◌≤◌, ◌^◌
from native.Bool use eqb, leb, ltb
from std.Bool use Bool, beq, cond, false, not, true, ◌&&◌, ◌||◌
from std.List use List, [], ◌∷◌
from std.Option use Option, none, some
from std.Path use ap, refl, subst, sym, ◌∙◌, ◌≡◌
from text.TextBytes use bytes
from RattleIntegers.Integer use ℤ, eqb_ℤ, leb_ℤ, ltb_ℤ, magnitude, modulo, neg_ℤ, negsuc, pos, ◌+ℤ◌, ◌-ℤ◌, ◌*ℤ◌
from Rattle.base.specs use Value, bool, chr, int, ok, of_list, symbol, tuple, u8k
from Rattle.ir.specs use base, core, global, literal, slot, ssa
use Rattle.eval.specs.Casts as cs
from Rattle.eval.specs.Code use Code
from Rattle.eval.specs.EvalIr use Answers, TraceEntry, read_in
from Rattle.eval.specs.Process use Process
from Rattle.eval.specs.Store use Version
use Rattle.lower.specs.Lemmas.Calls as cl
use Rattle.lower.specs.Lemmas.Drive as dr
from Rattle.lower.specs.Lemmas.Opened use running
use Rattle.lower.specs.Lemmas.Rounds as rd
use Rattle.prelude_laws.specs.Lemmas.Builtins as bu
use Rattle.prelude_laws.specs.Lemmas.Conversions as cv
use Rattle.prelude_laws.specs.Lemmas.Counts as ct
use Rattle.prelude_laws.specs.Lemmas.Families as fm
from Rattle.prelude_laws.specs.Lemmas.Families use bs0, w0
use Rattle.prelude_laws.specs.Lemmas.FamilyNames as nm
from Rattle.prelude_laws.specs.Lemmas.Integers use In, IntType, by_type, int64, num, signed, sized, width
use Rattle.prelude_laws.specs.Lemmas.Integers as ig
use Rattle.prelude_laws.specs.Lemmas.Operators as op
use Rattle.prelude_laws.specs.Lemmas.Program as pg
use Rattle.prelude_laws.specs.Lemmas.Straight as st
use Rattle.prelude_laws.specs.Lemmas.Warm as wm
${others.map(o => `use Rattle.prelude_laws.specs.Lemmas.${o} as ${o}\n`).join("")}`;
