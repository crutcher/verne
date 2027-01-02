// A law in a running program: from `NAME-body`, which holds wherever the functions that it calls are Base's, to the call itself in every
// process that has grown from Base (`lemmas/InPrograms.antt`).
import { type Law, type Method, Cannot, constant, fitting, idOf, inHalf, onlyA, params, symbol, valueOf } from "./evaluate";
import type { Made } from "./generate";
import { vA } from "./terms";

/** What a law needs of a program: the calls whose types are made, and the names that it relies on. */
export interface Placed { law: Law; relies: string[]; family: boolean }

const sample = (k: string): string => (k === "T" ? "num T (pos 1)" : k === "int64" ? "num int64 (pos 1)" : k === "bool" ? "bool true" : k === "chr" ? "chr 0" : k === "missing" ? "op.missing_v" : k === "core" ? "op.core_v" : '(symbol (bytes "ifelse"))');
const binderType = (k: string) => (k === "T" || k === "int64" ? "ℤ" : k === "bool" ? "Bool" : "ℕ");
const isBytes = (f: string) => `(bytes "${f}")`;
const value = (f: string) => valueOf(f) ?? `nm.${idOf(f)}_v`;
const entered = (f: string) => `il.enters_as ${isBytes(f)} ${value(f)}`;
const read = (f: string) => `il.reads_as ${isBytes(f)} ${value(f)}`;
const core = 'il.core_as (bytes "ifelse") op.choice';
const union = (xs: string[]) => [...new Set(xs)];
const family = (m: Method) => m.args.includes("T") || m.args.includes("type");
const where = (p: Placed, file: string) => (p.law.file === file ? "" : `${inFile(p.law.file)}.`);
export const inFile = (file: string) => file.replace("Family", "Program");
const listed = (xs: string[]) => `(${xs.concat("[]").join(" ∷ ")})`;
/** The evidence that `xs` stand at their places in `rs`. */
const places = (rs: string[], xs: string[]) => `${listed(xs.map(x => String(rs.indexOf(x))))} H ${xs.reduce(r => `(refl, ${r})`, "tt")}`;

function binders(m: Method, fits: string[]) {
  const names = m.args.map((_, i) => params[i]!).filter((_, i) => !constant(m.args[i]!)), kinds = m.args.filter(k => !constant(k));
  const hyp = fits.map(n => fitting(n, m).n);
  return { names, kinds, hyp, dom: [family(m) ? "(T : IntType)" : "", m.only ? `(s : ${onlyA(m.only)})` : "", ...kinds.map((k, i) => `(${names[i]} : ${binderType(k)})`), ...fits.map(n => `(${fitting(n, m).n} : ${fitting(n, m).t})`)].filter(Boolean).join(" "),
    uses: [family(m) ? "T" : "", m.only ? "s" : "", ...names, ...hyp].filter(Boolean).join(" ") };
}

export function inProgram(made: Made, all: Placed[], file: string): { text: string; placed: Placed } {
  const { law, run: r, code: c } = made, m = law.m, id = m.id, F = `${law.file}.`, fam = family(m);
  if (m.args.includes("type")) throw new Cannot("an argument that is a type", m.f);
  if (c.sp.length) throw new Cannot("a method with `where`", m.f);
  if (c.builtin && m.args.includes("missing")) throw new Cannot("a builtin that reads the program's types", m.f);
  if (!c.settled) throw new Cannot("another method of Base that types made later could open", m.f);
  const own = [value(m.f), ...m.args.map(sample)].concat("[]").join(" ∷ "), t = fam ? " T" : "";
  // The laws that it uses, in the order of the calls.
  const used = r.needs.flatMap(n => ("call" in n.of && n.of.law ? [{ need: n, p: all.find(p => p.law === (n.of as { law: Law }).law), at: n.of.ty ?? "", rest: n.of.rest ?? "" }] : []));
  for (const u of used) if (!u.p) throw new Cannot("a callee's law that isn't proved in a program", (u.need.of as { call: string }).call);
  const calls = used.map(u => `${where(u.p!, file)}${u.p!.law.m.id}-types${u.p!.family ? ` ${u.at}` : ""}`);
  const rest = (i: number): string => (i >= calls.length ? "[]" : `(${calls.slice(i).concat("[]").join(" ++ ")})`);
  let relies = [entered(m.f), ...used.flatMap(u => u.p!.relies)];
  for (const n of r.needs) if ("name" in n.of) { if (!relies.includes(entered(n.of.name))) relies.push(read(n.of.name)); }
  else if (!n.of.law) {
    if (n.field.startsWith("core_ifelse")) relies.push(core);
    else throw new Cannot("a builtin that reads the program's types", n.field);
  }
  relies = union(relies);
  const b = binders(m, law.fits), args = `(${m.args.map((k, i) => vA(symbol(k, params[i]!))).concat("[]").join(" ∷ ")})`;
  const un = c.slots.some(s => s.startsWith("\u00ff")), code = `(${F}${id}_code${un ? ` ${F}${id}_un` : ""} ${F}${id}_site)`;
  const head = m.named ? `(global base ${isBytes(m.f)})` : `(literal ${value(m.f)})`;
  const nodes = (xs: string[]): string => xs.reduceRight((rest, x) => `(ip.kind_node (${x}), (λ S. refl), refl, ${rest})`, "tt");
  const way = m.named ? `il.by-name ${isBytes(m.f)} ${value(m.f)} _ (λ bs m. refl)` : c.builtin ? `bu.falls ${value(m.f)} _ (ip.refusal ${value(m.f)} ${args}) (λ bs m. dr.same) (λ m. dr.same) refl (λ p. refl) (λ bs m. dr.same)` : `il.plain ${value(m.f)} _ refl`;
  const record = (T: string) => `record { j = ip.place (ip.kinds (${own.replace(/\bT\b/g, T)})); h = _; e = _; settles = record { typed = ${nodes([value(m.f), ...m.args.map(k => sample(k).replace(/\bT\b/g, T))])}; below = refl; nonempty = refl; closed = refl; callee = refl; leaves = refl; living = refl; misses = refl; ordered = refl; picks = refl; alone = refl; chosen = refl; sig = refl; body_is = refl; args = refl }; number = refl; way = ${way.replace(/\bT\b/g, T)}; written = refl }`;
  const known = `ip.Known ${head} ${value(m.f)} (${m.args.map(sample).concat("[]").join(" ∷ ")}) ${args} ${F}${id}_n ${code}`;
  const open = value(m.f).startsWith("nm.") ? ` ${value(m.f)}` : "";
  const unfold = `unfolding parsing running ip.base_image ${F}${id}_n ${F}${id}_site${un ? ` ${F}${id}_un fm.slot_name` : ""}${open}`;
  const kb = b.kinds.map((k, i) => `(${b.names[i]} : ${binderType(k)})`).join(" "), lam = (pre: string) => (pre || b.names.length ? `λ ${[pre, ...b.names].filter(Boolean).join(" ")}. ` : "");
  const o: string[] = [`-- **\`${m.f}(${m.args.map((k, i) => (constant(k) ? k : params[i])).join(", ")})\` in a program.**`];
  o.push(`abbrev pub ${id}-types : ${fam ? "IntType → " : ""}List (List Value)`, `${id}-types${t} = (${own}) ∷ ${rest(0)}`);
  o.push(`abbrev pub ${id}-relies : List il.Relies`, `${id}-relies = ${relies.join(" ∷ ")} ∷ []`);
  if (fam) {
    o.push(`abbrev ${id}-Known : IntType → Type 0`, `${id}-Known T = ${m.only ? onlyA(m.only) + " → " : ""}${kb ? kb + " → " : ""}${known}`);
    o.push(`${id}-known : (T : IntType) → ${id}-Known T`, unfold, `${id}-known = by_type ${id}-Known`);
    const types = ["int64", ...["u8k", "i8k", "u16k", "i16k", "u32k", "i32k", "u64k", "i128k", "u128k"].map(k => `(sized ${k})`)];
    o.push(...types.map((T, i) => `  (${!m.only ? lam("") + record(T) : inHalf(m.only, i) ? lam("e") + record(T) : m.only === "signed" || m.only === "int64" ? "λ e. op.cc_no e" : "λ e. op.cc_yes e"})`));
  } else o.push(`${id}-known : ${kb ? kb + " → " : ""}${known}`, unfold, `${id}-known${b.names.map(n => " " + n).join("")} = ${record("int64")}`);
  const d = law.d, e = law.e;
  o.push(`pub ${id}-method : ${b.dom ? b.dom + " " : ""}{ms : List Entry} {bs : List Code} {w : Version} {p : Process} → ip.Here ms bs w p (${id}-types${t}) ${id}-relies`);
  o.push(`  → rt.Method bs w p (ip.after (${id}-types${t}) p) ${head} ${args} ${vA(law.result)} ${d - 1} ${e}`);
  // The processes between the calls, and what holds in each.
  const P = [`(ip.after ((${own}) ∷ []) p)`]; for (const k of calls) P.push(`(ip.after (${k}) ${P.at(-1)})`);
  if (m.named) o.push("unfolding running");
  o.push(`${id}-method ${b.uses}${b.uses ? " " : ""}{ms} {bs} {w} {p} h =`, `  let h0 : ip.Here ms bs w ${P[0]} ${rest(0)} ${id}-relies = ip.next ((${own}) ∷ []) ${rest(0)} h in`);
  calls.forEach((k, i) => {
    const u = used[i]!.p!;
    o.push(`  let k${i} : ip.Here ms bs w ${P[i]} (${k}) ${where(u, file)}${u.law.m.id}-relies = ip.part (${k}) ${rest(i + 1)} ${places(relies, u.relies).replace(" H ", ` h${i} `)} in`);
    o.push(`  let h${i + 1} : ip.Here ms bs w ${P[i + 1]} ${rest(i + 1)} ${id}-relies = ip.next (${k}) ${rest(i + 1)} h${i} in`);
  });
  const stage = (s: string) => Number(/\bp(\d*)\b/.exec(s)?.[1] || 0);
  const fields = r.needs.map(n => {
    if ("name" in n.of) {
      const f = n.of.name, i = stage(n.type.slice(n.type.indexOf("(cl.hush "))), x = relies.indexOf(entered(f));
      return `${n.field} = ${x >= 0 ? `ip.names-at ${x}` : `ip.reads-at ${relies.indexOf(read(f))}`} ${isBytes(f)} ${value(f)} h${i} refl`;
    }
    const i = stage(n.type.slice("cl.Calls bs w ".length)), k = used.findIndex(u => u.need === n);
    if (k >= 0) return `${n.field} = ${where(used[k]!.p!, file)}${used[k]!.p!.law.m.id}${used[k]!.p!.family ? ` ${used[k]!.at}` : ""}${used[k]!.rest ? " " + used[k]!.rest : ""} k${k}`;
    if (n.field.startsWith("core_ifelse")) return `${n.field} = ip.core_ifelse-at ${relies.indexOf(core)} h${i} refl`;
    throw new Cannot("a builtin that reads the program's types", n.field);
  });
  const body = `${F}${id}-body bs w ${P.join(" ")}${r.values.map(v => ` nm.${v}_v`).join("")}${b.uses ? " " + b.uses : ""}${fields.length ? ` (record { ${fields.join("; ")} })` : ""}${un ? ` ${F}${id}_un` : ""} ${F}${id}_site ${F}${id}_n ${value(m.f)}`;
  o.push(`  record { p1 = _; n = _; c = _; fv = _; entering = ip.${m.named ? "enters_named" : "enters"} ${value(m.f)} (${m.args.map(sample).concat("[]").join(" ∷ ")}) ${args} ${F}${id}_n ${code}${m.named ? " " + isBytes(m.f) : ""} (${id}-known${t}${m.only ? " s" : ""}${b.names.map(n => " " + n).join("")}) ${m.named ? "" : isBytes(m.f) + " "}h refl; body = ${body} }`);
  o.push(`pub ${id} : ${b.dom ? b.dom + " " : ""}{ms : List Entry} {bs : List Code} {w : Version} {p : Process} → ip.Here ms bs w p (${id}-types${t}) ${id}-relies`);
  o.push(`  → cl.Calls bs w p (ip.after (${id}-types${t}) p) ${head} ${args} ${vA(law.result)} ${d} ${e}`, `${id} ${b.uses}${b.uses ? " " : ""}h = rt.method-calls (${id}-method ${b.uses}${b.uses ? " " : ""}h)`);
  return { text: o.join("\n"), placed: { law, relies, family: fam } };
}

/** The law of a function whose methods for signed and for unsigned types differ, from those two laws. */
export function joinedInProgram(law: Law, all: Placed[]): { text: string; placed: Placed } {
  const m = law.m, id = m.id;
  const [x, y] = ["signed", "unsigned"].map(s => all.find(p => p.law.m.f === m.f && p.law.m.only === s && p.law.m.args.join() === m.args.join()));
  if (!x || !y) throw new Cannot("a callee's law that isn't proved in a program", `${m.f}, one of the two halves`);
  const relies = union([...x.relies, ...y.relies]), b = binders(m, law.fits), args = `(${m.args.map((k, i) => vA(symbol(k, params[i]!))).concat("[]").join(" ∷ ")})`;
  const calls = `cond (signed T) (${x.law.m.id}-types T) (${y.law.m.id}-types T)`;
  const goal = (L: string) => `ip.Here ms bs w p ${L} ${id}-relies → cl.Calls bs w p (ip.after ${L} p) (literal ${value(m.f)}) ${args} ${vA(law.result)} ${law.d} ${law.e}`;
  const half = (p: Placed) => `(λ s. subst (λ q. ${goal(`(cond q (${x.law.m.id}-types T) (${y.law.m.id}-types T))`)}) (sym s) (λ h. cl.more ${law.d} ${law.e} omega omega (${p.law.m.id} T s ${[...b.names, ...p.law.fits.map(n => "abc"[params.indexOf(n)]!)].join(" ")} (ip.part (${p.law.m.id}-types T) [] ${places(relies, p.relies).replace(" H ", " h ")}))))`;
  return { text: [`-- **\`${m.f}(${m.args.map((_, i) => params[i]).join(", ")})\` in a program.**`, `abbrev pub ${id}-types : IntType → List (List Value)`, `${id}-types T = ${calls}`, `abbrev pub ${id}-relies : List il.Relies`, `${id}-relies = ${relies.join(" ∷ ")} ∷ []`,
    `pub ${id} : ${b.dom} {ms : List Entry} {bs : List Code} {w : Version} {p : Process} → ${goal(`(${id}-types T)`)}`, `${id} ${b.uses} {ms} {bs} {w} {p} = ig.by_sign T ${half(x)} ${half(y)}`].join("\n"), placed: { law, relies, family: true } };
}

export const programHead = (file: string, words: string, others: string[]) => `-- Written by \`families.ts\`: ${words.replace(/\.$/, "")}, in every program that has grown from Base: each law for every process with its \`ip.Here\`.
from Prim.Native.Nat use ℕ, ◌^◌
from native.Bool use eqb, leb, ltb
from std.Bool use Bool, beq, cond, false, not, true, ◌&&◌, ◌||◌
from std.List use List, [], ◌∷◌, ◌++◌
from std.Path use refl, subst, sym, ◌≡◌
from text.TextBytes use bytes
from RattleIntegers.Integer use ℤ, eqb_ℤ, leb_ℤ, ltb_ℤ, magnitude, modulo, neg_ℤ, negsuc, pos, ◌+ℤ◌, ◌-ℤ◌, ◌*ℤ◌
from Rattle.base.specs use Value, bool, chr, i128k, i16k, i32k, i8k, int, of_list, symbol, tuple, u128k, u16k, u32k, u64k, u8k
from Rattle.dispatch.types use Entry
from Rattle.ir.specs use base, global, literal
use Rattle.eval.specs.Casts as cs
from Rattle.eval.specs.Code use Code
from Rattle.eval.specs.Process use Process
from Rattle.eval.specs.Store use Version
use Rattle.lower.specs.Lemmas.Calls as cl
use Rattle.lower.specs.Lemmas.Drive as dr
use Rattle.lower.specs.Lemmas.Returns as rt
use Rattle.lower.specs.Lemmas.InProgram as il
from Rattle.lower.specs.Lemmas.Opened use parsing, running
use Rattle.prelude_laws.specs.Lemmas.Builtins as bu
use Rattle.prelude_laws.specs.Lemmas.Conversions as cv
use Rattle.prelude_laws.specs.Lemmas.Counts as ct
use Rattle.prelude_laws.specs.Lemmas.Families as fm
use Rattle.prelude_laws.specs.Lemmas.FamilyNames as nm
use Rattle.prelude_laws.specs.Lemmas.InPrograms as ip
from Rattle.prelude_laws.specs.Lemmas.Integers use In, IntType, by_type, int64, num, signed, sized, width
use Rattle.prelude_laws.specs.Lemmas.Integers as ig
use Rattle.prelude_laws.specs.Lemmas.Operators as op
use Rattle.prelude_laws.specs.Lemmas.${file} as ${file}
${others.map(o => `use Rattle.prelude_laws.specs.Lemmas.${o} as ${o}\n`).join("")}`;
