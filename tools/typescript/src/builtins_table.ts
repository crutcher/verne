#!/usr/bin/env bun
/**
 * eval's builtins, from one table (#1766): `crates/verne/eval/builtins.tsv` is the list, and this writes
 * the code, the spec and the proofs that used to repeat it by hand.
 *
 *     bun tools/typescript/src/builtins_table.ts            write the outputs
 *     bun tools/typescript/src/builtins_table.ts --check    exit 1 if an output differs from what it would write
 *     bun tools/typescript/src/builtins_table.ts --outputs  the table's path and the outputs', as JSON (for merge_queue)
 *
 * The table has one row per name a program calls, in the order `op_of` tries them:
 *
 *     key   name   kind   prints   nothrow   min   max   flags
 *
 * - `key` names the row in what this writes (`sound-KEY`): a lower-case identifier, never a number.
 * - `kind` is `op` (a builtin with its own operation), `intrinsic` (a float intrinsic), or `=KEY`, another
 *   name for KEY's operation (`÷` is `=div`). An `op` row's name is how its function prints (`canon`).
 * - An operation's number is not written: it is the row's place among the `op` rows, from 1, or among the
 *   `intrinsic` rows, from `INTRINSIC_BASE` (1000, #2376). A layer that adds a row at the end changes no other row's number.
 * - `prints`, `nothrow`, `min` and `max` (`-` for any number) are the facts `proofs/Table.antt`'s `Sound`
 *   states, proved for each row here (`proofs/TableSound.antt`).
 * - `flags`, comma-separated or `-`: `core` (Core's function, under `Core.Builtin`), `proc` (reads the
 *   process's definitions), `nofn` (no function value a program can read), `kw` (Base's function has
 *   methods that take keywords, `!isempty(Base.kwarg_decl(m))` for one of `methods(f)` in the reference
 *   Julia: a keyword call of it is refused, not a `MethodError`, #2559), `num` (Base's methods of it on a
 *   `Number` go through promotion or `Number`'s generic fallbacks: an instance of a program's own number
 *   given to it is refused, #1070), and `fuzz` (eval's difftest driver calls it by name, in table order).
 *   An intrinsic row takes only `proc`: one that reads or writes the heap (`pointerref`, `pointerset`, #3380).
 *
 * Each intrinsic is also called by the name its value shows, `Core.Intrinsics.NAME`; those rows are
 * derived, not written.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cratePath } from "../lib/crate_dirs.ts";
import { ROOT } from "../lib/toolkit.ts";

const EVAL = cratePath("eval");
export const TABLE = `${EVAL}/builtins.tsv`;
export const OUT_CODE = `${EVAL}/src/ops.rt`;
/** The keys whose test another crate calls too (crates/verne/orders/src/turns.rt, #4600). */
const OUTSIDE = new Set(["println", "print", "typeof", "isa", "fieldtype"]);
export const OUT_SPEC = `${EVAL}/specs/Ops.antt`;
export const OUT_SOUND = `${EVAL}/proofs/TableSound.antt`;
export const OUT_DRIVER = `${EVAL}/driver/src/names.rt`;
export const OUTPUTS = [OUT_CODE, OUT_SPEC, OUT_SOUND, OUT_DRIVER];

export const INTRINSIC_BASE = 1000;
/** How many names each part of `op_of`'s code looks up (#2352). */
const LOOKUP_PART = 80;
export const INTRINSIC_PREFIX = "Core.Intrinsics.";
const FLAGS = new Set(["core", "proc", "nofn", "kw", "num", "fuzz"]);
const HEADER = "key\tname\tkind\tprints\tnothrow\tmin\tmax\tflags";

export type Row = {
  key: string;
  name: string;
  kind: "op" | "intrinsic" | "alias";
  aliasOf: string | null;
  prints: boolean;
  nothrow: boolean;
  min: number;
  max: number | null;
  flags: Set<string>;
  op: number;
  line: number;
};

/** A table's rows, numbered; throws on a malformed one, naming its line. */
export function parse(text: string): Row[] {
  const lines = text.split("\n");
  if (lines[0] !== HEADER) throw new Error(`${TABLE}:1: the header must be: ${HEADER.replaceAll("\t", " ")}`);
  const rows: Row[] = [];
  const fail = (n: number, why: string): never => {
    throw new Error(`${TABLE}:${n}: ${why}`);
  };
  const bool = (n: number, s: string | undefined): boolean =>
    s === "true" ? true : s === "false" ? false : fail(n, `expected true or false, not ${JSON.stringify(s)}`);
  const nat = (n: number, s: string | undefined): number =>
    s !== undefined && /^\d+$/.test(s) ? Number(s) : fail(n, `expected a number, not ${JSON.stringify(s)}`);
  lines.slice(1).forEach((l, i) => {
    const n = i + 2;
    if (l === "") return;
    const f = l.split("\t");
    if (f.length !== 8) fail(n, `expected 8 tab-separated fields, found ${f.length}`);
    const [key, name, kind, prints, nothrow, min, max, flags] = f as [string, string, string, string, string, string, string, string];
    if (!/^[a-z][a-z0-9_]*$/.test(key)) fail(n, `a key is a lower-case identifier: ${JSON.stringify(key)}`);
    if (name === "" || name.includes("\t")) fail(n, "a name can't be empty");
    const alias = kind.startsWith("=") ? kind.slice(1) : null;
    if (alias === null && kind !== "op" && kind !== "intrinsic") fail(n, `kind is op, intrinsic or =KEY, not ${JSON.stringify(kind)}`);
    const fl = new Set(flags === "-" ? [] : flags.split(","));
    for (const x of fl) if (!FLAGS.has(x)) fail(n, `unknown flag ${JSON.stringify(x)}`);
    rows.push({
      key,
      name,
      kind: alias === null ? (kind as "op" | "intrinsic") : "alias",
      aliasOf: alias,
      prints: bool(n, prints),
      nothrow: bool(n, nothrow),
      min: nat(n, min),
      max: max === "-" ? null : nat(n, max),
      flags: fl,
      op: 0,
      line: n,
    });
  });
  number(rows);
  return rows;
}

/** Gives each row its operation, and checks keys, names and aliases. */
function number(rows: Row[]): void {
  const byKey = new Map<string, Row>();
  const names = new Set<string>();
  let ops = 0;
  let intrinsics = 0;
  for (const r of rows) {
    if (byKey.has(r.key)) throw new Error(`${TABLE}:${r.line}: key ${r.key} is already line ${byKey.get(r.key)?.line}'s`);
    if (names.has(r.name)) throw new Error(`${TABLE}:${r.line}: name ${r.name} is already in the table`);
    byKey.set(r.key, r);
    names.add(r.name);
    if (r.kind === "op") r.op = ++ops;
    if (r.kind === "intrinsic") {
      r.op = INTRINSIC_BASE + intrinsics++;
      for (const x of r.flags) if (x !== "proc") throw new Error(`${TABLE}:${r.line}: an intrinsic row takes only the flag proc`);
    }
  }
  if (ops >= INTRINSIC_BASE) throw new Error(`${TABLE}: ${ops} operations reach the intrinsics' numbers (${INTRINSIC_BASE})`);
  for (const r of rows) {
    if (r.kind !== "alias") continue;
    const t = byKey.get(r.aliasOf ?? "");
    if (t === undefined || t.kind !== "op") throw new Error(`${TABLE}:${r.line}: =${r.aliasOf} names no op row`);
    r.op = t.op;
    for (const x of r.flags) if (x !== "fuzz") throw new Error(`${TABLE}:${r.line}: an alias row takes only the flag fuzz`);
  }
  for (const r of rows) if (r.kind === "intrinsic" && names.has(INTRINSIC_PREFIX + r.name)) throw new Error(`${TABLE}:${r.line}: ${INTRINSIC_PREFIX}${r.name} is derived`);
}

export const opRows = (rows: Row[]) => rows.filter((r) => r.kind === "op");
export const intrinsicRows = (rows: Row[]) => rows.filter((r) => r.kind === "intrinsic");

/** Every name `op_of` knows, in its order: the table's, then each intrinsic's shown name. */
export function lookupRows(rows: Row[]): { key: string; name: string; row: Row }[] {
  return [
    ...rows.map((r) => ({ key: r.key, name: r.name, row: r })),
    ...intrinsicRows(rows).map((r) => ({ key: `core_${r.key}`, name: INTRINSIC_PREFIX + r.name, row: r })),
  ];
}

/** A Rattle byte-string literal's contents. */
export function rattleBytes(s: string): string {
  let out = "";
  for (const b of Buffer.from(s, "utf8")) {
    if (b >= 0x20 && b < 0x7f && b !== 0x22 && b !== 0x5c) out += String.fromCharCode(b);
    else out += `\\x${b.toString(16).padStart(2, "0")}`;
  }
  return out;
}

/** An AnTT string literal's contents. */
const anttString = (s: string) => s.replaceAll("\\", "\\\\").replaceAll('"', '\\"');

/** The runs of consecutive numbers in `ns`, ascending. */
export function runs(ns: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (const n of [...ns].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && last[1] + 1 === n) last[1] = n;
    else out.push([n, n]);
  }
  return out;
}

/** Membership of `k` in `ns`, in Rattle and in AnTT, as runs. */
function member(ns: number[]): { code: string; spec: string } {
  const rs = runs(ns);
  if (rs.length === 0) return { code: "false", spec: "false" };
  if (rs.length === 1 && rs[0]![0] !== rs[0]![1]) {
    const [a, b] = rs[0]!;
    return { code: `(${a} <= k) & (k <= ${b})`, spec: `leb ${a} k && leb k ${b}` };
  }
  return {
    code: rs.map(([a, b]) => (a === b ? `(k == ${a})` : `((${a} <= k) & (k <= ${b}))`)).join(" | "),
    spec: rs.map(([a, b]) => (a === b ? `eqb k ${a}` : `(leb ${a} k && leb k ${b})`)).join(" || "),
  };
}

/** Non-membership terms, `& !(…)` each, in Rattle and in AnTT. */
function notMember(ns: number[]): { code: string; spec: string } {
  const rs = runs(ns);
  return {
    code: rs.map(([a, b]) => (a === b ? ` & !(k == ${a})` : ` & !((${a} <= k) & (k <= ${b}))`)).join(""),
    spec: rs.map(([a, b]) => (a === b ? ` && not (eqb k ${a})` : ` && not (leb ${a} k && leb k ${b})`)).join(""),
  };
}

const flagged = (rows: Row[], f: string) => [...opRows(rows), ...intrinsicRows(rows)].filter((r) => r.flags.has(f)).map((r) => r.op);

export function code(rows: Row[]): string {
  const ops = opRows(rows);
  const intr = intrinsicRows(rows);
  const last = intr.length ? intr[intr.length - 1]!.op : INTRINSIC_BASE - 1;
  const core = member(flagged(rows, "core"));
  const proc = member(flagged(rows, "proc"));
  const kw = member(flagged(rows, "kw"));
  const num = member(flagged(rows, "num"));
  const nofn = notMember(flagged(rows, "nofn"));
  const o: string[] = [];
  o.push(
    `//! eval's builtins by number (#1766). Generated by tools/typescript/src/builtins_table.ts from`,
    `//! \`builtins.tsv\`: don't edit it by hand; add a row there.`,
    ``,
    `ghost { use Rattle.eval.specs.Ops as spec };`,
    ``,
    `use lexer::scan::same;`,
    ``,
    `/// How many operations have a function value (\`spec.OPS\`): the intrinsics after them (from ${INTRINSIC_BASE}) have none.`,
    `pub const OPS: u64 = ${ops.length};`,
    ``,
    `/// The first intrinsic's operation (\`spec.INTRINSIC_BASE\`, #2376): intrinsic \`k\` (from 0, in the table's order) is \`INTRINSIC_BASE + k\`.`,
    `pub const INTRINSIC_BASE: u64 = ${INTRINSIC_BASE};`,
    ``,
    `/// Operation \`k\`'s function as Julia shows it (\`spec.canon\`, #667): its name, and an intrinsic's`,
    `/// \`${INTRINSIC_PREFIX}\` path (#1607).`,
    `pub fn canon(k: u64) -> &'static [u8]`,
    `    ensures { result.now ≡ spec.canon k }`,
    `{`,
  );
  for (const r of ops) o.push(`    if k == ${r.op} {`, `        return b"${rattleBytes(r.name)}";`, `    }`);
  for (const r of intr) o.push(`    if k == ${r.op} {`, `        return b"${rattleBytes(INTRINSIC_PREFIX + r.name)}";`, `    }`);
  o.push(`    b""`, `}`, ``);
  o.push(
    `/// Whether operation \`k\` reads the process's definitions (\`spec.proc_op\`, #740).`,
    `pub fn proc_op(k: u64) -> bool`,
    `    ensures { result ≡ spec.proc_op k }`,
    `{`,
    `    ${proc.code}`,
    `}`,
    ``,
    `/// Whether operation \`k\`'s function in Base has methods that take keywords (\`spec.kw_op\`, #2559).`,
    `pub fn kw_op(k: u64) -> bool`,
    `    ensures { result ≡ spec.kw_op k }`,
    `{`,
    `    ${kw.code}`,
    `}`,
    ``,
    `/// Whether operation \`k\`'s methods in Base on a \`Number\` promote, or are \`Number\`'s generic fallbacks (\`spec.num_op\`, #1070).`,
    `pub fn num_op(k: u64) -> bool`,
    `    ensures { result ≡ spec.num_op k }`,
    `{`,
    `    ${num.code}`,
    `}`,
    ``,
    `/// Whether operation \`k\`'s function is Core's (\`spec.core_op\`).`,
    `pub fn core_op(k: u64) -> bool`,
    `    ensures { result ≡ spec.core_op k }`,
    `{`,
    `    ${core.code}`,
    `}`,
    ``,
    `/// Whether operation \`k\` is a function a program can read (\`spec.fn_op\`).`,
    `pub fn fn_op(k: u64) -> bool`,
    `    ensures { result ≡ spec.fn_op k }`,
    `{`,
    `    (1 <= k) & (k <= OPS)${nofn.code}`,
    `}`,
    ``,
    `/// Whether operation \`k\` is a float intrinsic (\`spec.is_intrinsic_op\`).`,
    `pub fn is_intrinsic_op(k: u64) -> bool`,
    `    ensures { result ≡ spec.is_intrinsic_op k }`,
    `{`,
    `    (${INTRINSIC_BASE} <= k) & (k <= ${last})`,
    `}`,
    ``,
    `/// A builtin's operation, by its name (\`spec.op_of\`): 0 for a name that isn't one. The spec's \`op_of\` is`,
    `/// shut (#2762), so its one goal is answered in \`proofs/Ops.antt\`, where it is opened.`,
    `pub fn op_of(n: &[u8]) -> u64`,
    `    ensures { result ≡ spec.op_of n.now }`,
    `{`,
    `    op_of_from_0(n)`,
    `}`,
    ``,
  );
  // In parts of `LOOKUP_PART` names (#2352): each goal of one function knows every name before it isn't
  // the one asked, so one function over all of them meets the tactic's limit at its last names.
  const names = lookupRows(rows);
  const parts: (typeof names)[] = [];
  for (let i = 0; i < names.length; i += LOOKUP_PART) parts.push(names.slice(i, i + LOOKUP_PART));
  parts.forEach((part, p) => {
    o.push(
      p === 0 ? `/// The names from the first on (\`spec.lookup_from\`).` : `/// The names from the ${p * LOOKUP_PART}th on (\`spec.lookup_from\`).`,
      `fn op_of_from_${p * LOOKUP_PART}(n: &[u8]) -> u64`,
      `    ensures { result ≡ spec.lookup_from ${p * LOOKUP_PART} n.now }`,
      `{`,
    );
    for (const l of part) o.push(`    if same(n, b"${rattleBytes(l.name)}") {`, `        return ${l.row.op};`, `    }`);
    o.push(p + 1 < parts.length ? `    op_of_from_${(p + 1) * LOOKUP_PART}(n)` : `    0`, `}`, ``);
  });
  o.push(
    `/// Whether \`x\` names one of \`${INTRINSIC_PREFIX}\`' functions that eval runs, by the name a program`,
    `/// writes (\`spec.is_intrinsic_name\`; lowering's \`is_intrinsic\`, #1595).`,
    `pub fn is_intrinsic_name(x: &[u8]) -> bool`,
    `    ensures { result ≡ spec.is_intrinsic_name x.now }`,
    `{`,
    ...intr.map((r, i) => `    ${i === 0 ? "" : "| "}same(x, b"${rattleBytes(r.name)}")`.replace(/^    \| /, "        | ")),
    `}`,
    ``,
  );
  o.push(
    `// ---- Each operation by its key (#1766): code that tests an operation calls these, never a number, so`,
    `// that its proof's goals are named by the key (\`if-is_tuple\`) and stay put when rows are added.`,
    ``,
  );
  for (const r of [...ops, ...intr]) o.push(`/// \`${r.name}\`'s operation (\`spec.OP_${r.key.toUpperCase()}\`).`, `pub const OP_${r.key.toUpperCase()}: u64 = ${r.op};`, ``);
  for (const r of [...ops, ...intr])
    o.push(
      `/// Whether operation \`k\` is \`${r.name}\`'s (\`spec.is_${r.key}\`).`,
      `pub${OUTSIDE.has(r.key) ? "" : "(crate)"} fn is_${r.key}(k: u64) -> bool`,
      `    ensures { result ≡ spec.is_${r.key} k }`,
      `{`,
      `    k == ${r.op}`,
      `}`,
      ``,
    );
  return o.join("\n");
}

const maxOf = (r: Row) => (r.max === null ? "none" : `(some ${r.max})`);

export function spec(rows: Row[]): string {
  const ops = opRows(rows);
  const intr = intrinsicRows(rows);
  const last = intr.length ? intr[intr.length - 1]!.op : INTRINSIC_BASE - 1;
  const core = member(flagged(rows, "core"));
  const proc = member(flagged(rows, "proc"));
  const kw = member(flagged(rows, "kw"));
  const num = member(flagged(rows, "num"));
  const nofn = notMember(flagged(rows, "nofn"));
  const o: string[] = [];
  o.push(
    `-- eval's builtins by name and number (#1766). Generated by tools/typescript/src/builtins_table.ts from`,
    `-- \`builtins.tsv\`: don't edit it by hand; add a row there. \`Builtins.antt\` passes these on.`,
    `from Prim.Native.Nat use ℕ, zero, suc, ◌-◌`,
    `from native.Bool use eqb, leb`,
    `from std.Bool use Bool, cond, true, false, not, ◌&&◌, ◌||◌`,
    `from std.List use List, [], ◌∷◌`,
    `from std.Option use Option, some, none`,
    `from native.List use get_elem?, drop`,
    `from text.TextBytes use bytes`,
    `from Rattle.lexer.specs.Lex use same`,
    ``,
    `-- Each builtin's name (aliases, \`div\` and \`÷\`, \`≤\` and \`<=\`, share an operation), its operation, and`,
    `-- facts proved of it from the spec, as Julia's \`Compiler/src/tfuncs.jl\` (\`add_tfunc\`) and \`effects.jl\``,
    `-- keep them: whether it prints, whether it never throws, whatever its arguments, and how many arguments`,
    `-- it takes (\`proofs/TableSound.antt\`).`,
    `pub record Builtin : Type 0 where`,
    `  pub name : List ℕ`,
    `  pub op : ℕ`,
    `  pub prints : Bool`,
    `  pub nothrow : Bool`,
    `  -- How many arguments it takes: at least \`min\`, at most \`max\` (none: any number). Fewer or more`,
    `  -- throw (Julia's \`add_tfunc(f, minarg, maxarg, ...)\`).`,
    `  pub min : ℕ`,
    `  pub max : Option ℕ`,
    ``,
    `abbrev pub entry : List ℕ → ℕ → Bool → Bool → ℕ → Option ℕ → Builtin`,
    `entry n o pr nt mn mx = record { name = n; op = o; prints = pr; nothrow = nt; min = mn; max = mx }`,
    ``,
    `-- The table, in the order a name is looked up; then each intrinsic again, by the name its value shows`,
    `-- (#1607): a call through the value, which Julia's interpreter runs (\`intrinsic_named\`).`,
    `abbrev pub table : List Builtin`,
    `table =`,
  );
  for (const l of lookupRows(rows)) {
    const r = l.row;
    o.push(`  entry (bytes "${anttString(l.name)}") ${r.op} ${r.prints} ${r.nothrow} ${r.min} ${maxOf(r)} ∷`);
  }
  o.push(
    `  []`,
    ``,
    `-- A name's entry's operation: 0 for a name that isn't a builtin's.`,
    `abbrev pub lookup : List ℕ → List Builtin → ℕ`,
    `lookup n [] = 0`,
    `lookup n (x ∷ xs) = cond (same n (Builtin.name x)) (Builtin.op x) (lookup n xs)`,
    ``,
    `-- A builtin's operation, by its name: 0 for a name that isn't one. Shut (#2762): a goal about a name the`,
    `-- table doesn't spell out sees \`op_of n\` as one unknown, so its proof costs the same however many rows`,
    `-- there are. Unfold it only to compute it at a name written out (\`unfolding op_of\`, as \`TableSound\` does).`,
    `unfoldable pub op_of : List ℕ → ℕ`,
    `op_of n = lookup n table`,
    ``,
    `-- The operation of a name among the table's from the \`k\`th on (#2352): the code looks names up in parts.`,
    `abbrev pub lookup_from : ℕ → List ℕ → ℕ`,
    `lookup_from k n = lookup n (drop k table)`,
    ``,
    `-- How many operations have a function value: the intrinsics after them (${INTRINSIC_BASE} to ${last}) have none.`,
    `abbrev pub OPS : ℕ`,
    `OPS = ${ops.length}`,
    ``,
    `-- The first intrinsic's operation (#2376): intrinsic \`k\` (from 0, in the table's order) is \`INTRINSIC_BASE + k\`.`,
    `abbrev pub INTRINSIC_BASE : ℕ`,
    `INTRINSIC_BASE = ${INTRINSIC_BASE}`,
    ``,
    `-- Each operation's name as Julia prints its function, from operation 1.`,
    `abbrev pub fn_names : List (List ℕ)`,
    `fn_names =`,
  );
  for (const r of ops) o.push(`  bytes "${anttString(r.name)}" ∷`);
  o.push(`  []`, ``, `-- Each intrinsic's name as Julia shows its value, from operation ${INTRINSIC_BASE} (#1607).`, `abbrev pub intrinsic_names : List (List ℕ)`, `intrinsic_names =`);
  for (const r of intr) o.push(`  bytes "${anttString(INTRINSIC_PREFIX + r.name)}" ∷`);
  o.push(
    `  []`,
    ``,
    `-- Whether operation \`k\` is a float intrinsic (#1539).`,
    `abbrev pub is_intrinsic_op : ℕ → Bool`,
    `is_intrinsic_op k = leb ${INTRINSIC_BASE} k && leb k ${last}`,
    ``,
    `-- Operation \`k\`'s function as Julia shows it: its name, and an intrinsic's \`${INTRINSIC_PREFIX}\` path.`,
    `abbrev pub canon : ℕ → List ℕ`,
    `canon zero = []`,
    `canon (suc k) = elim (get_elem? fn_names k) [`,
    `  | some n ↦ n`,
    `  | none ↦ cond (is_intrinsic_op (suc k)) (elim (get_elem? intrinsic_names (suc k - ${INTRINSIC_BASE})) [ | some n ↦ n | none ↦ [] ]) []`,
    `]`,
    ``,
    `-- Whether operation \`k\` reads the process's definitions (#740): each evaluator runs those by`,
    `-- \`Reflect.run_builtin\`, never by \`call_full\`, which has no definitions to read.`,
    `abbrev pub proc_op : ℕ → Bool`,
    `proc_op k = ${proc.spec}`,
    ``,
    `-- Whether operation \`k\`'s function in Base has methods that take keywords (#2559): a keyword call`,
    `-- of it may run, or throw what its keywords' names decide (\`Keywords.kw_call\` runs \`string\`'s, #2046).`,
    `abbrev pub kw_op : ℕ → Bool`,
    `kw_op k = ${kw.spec}`,
    ``,
    `-- Whether operation \`k\`'s methods in Base on a \`Number\` go through promotion or \`Number\`'s generic`,
    `-- fallbacks (#1070): rc1 answers an instance of a program's own number by \`promote\`'s error, or a`,
    `-- method of Base's that the program's type doesn't have, which no builtin can tell apart, so it is refused.`,
    `abbrev pub num_op : ℕ → Bool`,
    `num_op k = ${num.spec}`,
    ``,
    `-- Whether operation \`k\`'s function is Core's, under \`Core.Builtin\`.`,
    `abbrev pub core_op : ℕ → Bool`,
    `core_op k = ${core.spec}`,
    ``,
    `-- Whether operation \`k\` is a function a program can read.`,
    `abbrev pub fn_op : ℕ → Bool`,
    `fn_op k = leb 1 k && leb k OPS${nofn.spec}`,
    ``,
    `-- Whether \`x\` names one of \`${INTRINSIC_PREFIX}\`' functions that eval runs, by the name a program writes`,
    `-- (lowering's \`is_intrinsic\`, #1595).`,
    `abbrev pub is_intrinsic_name : List ℕ → Bool`,
    `is_intrinsic_name x =`,
    ...intr.map((r, i) => `  same x (bytes "${anttString(r.name)}")${i === intr.length - 1 ? "" : " ||"}`),
    ``,
    `-- ---- Each operation by its key (#1766): its number, \`OP_KEY\`, and the test for it, \`is_KEY\`, which the`,
    `-- spec and the code use in place of a number.`,
    ``,
  );
  for (const r of [...ops, ...intr])
    o.push(
      `abbrev pub OP_${r.key.toUpperCase()} : ℕ`,
      `OP_${r.key.toUpperCase()} = ${r.op}`,
      ``,
      `abbrev pub is_${r.key} : ℕ → Bool`,
      `is_${r.key} k = eqb k OP_${r.key.toUpperCase()}`,
      ``,
    );
  return o.join("\n");
}

/** A row's `Sound` proof, from its facts alone. */
function soundProof(name: string, r: Row): string {
  const c = `(λ vs. IsThrown (call (bytes "${anttString(name)}") vs))`;
  const below = ["λ vs h. absurd (grind (h))", `below1 ${c} grind`, `below2 ${c} grind (λ a. grind)`, `below3 ${c} grind (λ a. grind) (λ a b. grind)`];
  const above = [null, `above1 ${c} (λ a b rest. grind)`, `above2 ${c} (λ a b c rest. grind)`, `above3 ${c} (λ a b c d rest. grind)`];
  const lo = below[r.min];
  const hi = r.max === null ? "tt" : above[r.max];
  if (lo === undefined || hi === undefined || hi === null) throw new Error(`${TABLE}:${r.line}: no proof for min ${r.min} and max ${r.max}`);
  const prints = r.prints ? "λ vs h. absurd (grind (h))" : "λ vs h. grind";
  const nothrow = r.nothrow ? "λ vs h. grind" : "λ vs h. absurd (grind (h))";
  return `(grind, ${prints}, ${nothrow}, ${lo}, ${hi})`;
}

export function sound(rows: Row[]): string {
  const all = lookupRows(rows);
  const o: string[] = [
    `-- Each row of the builtins' table is \`Sound\` (#350, #1766). Generated by tools/typescript/src/builtins_table.ts`,
    `-- from \`builtins.tsv\`: don't edit it by hand. A row whose facts the spec doesn't bear out fails here.`,
    `from std.Path use ◌≡◌`,
    `from std.Bool use true, false`,
    `from std.Option use some, none`,
    `from text.TextBytes use bytes`,
    `from Rattle.eval.specs.Ops use table, entry, op_of`,
    `from Rattle.eval.specs.Builtins use printed_raw, call`,
    `from Rattle.eval.crate.proofs.Table use Sound, AllSound, IsOk, IsThrown, AboveMax, below1, below2, below3, above1, above2, above3`,
    ``,
  ];
  for (const l of all) {
    const r = l.row;
    o.push(
      `pub sound-${l.key} : Sound (entry (bytes "${anttString(l.name)}") ${r.op} ${r.prints} ${r.nothrow} ${r.min} ${maxOf(r)})`,
      `unfolding printed_raw call IsOk IsThrown Sound AboveMax op_of`,
      `sound-${l.key} = ${soundProof(l.name, r)}`,
      ``,
    );
  }
  o.push(
    `pub table-sound : AllSound table`,
    `unfolding AllSound table`,
    `table-sound =`,
    ...all.map((l) => `  (sound-${l.key},`),
    `  tt${")".repeat(all.length)}`,
    ``,
  );
  return o.join("\n");
}

/** The names eval's driver calls by index: the rows flagged `fuzz`, in table order (`eval.jl` reads the same). */
export function driver(rows: Row[]): string {
  const o = [
    `//! The builtins' names that eval's driver calls, by index (#1766). Generated by`,
    `//! tools/typescript/src/builtins_table.ts from \`crates/verne/eval/builtins.tsv\`'s rows flagged \`fuzz\`:`,
    `//! don't edit it by hand. \`tools/julia/difftest/eval.jl\`'s \`NAMES\` reads the same rows.`,
    ``,
    `/// Name \`k\`.`,
    `pub fn name(k: u64) -> &'static [u8] {`,
    `    match k {`,
  ];
  rows.filter((r) => r.flags.has("fuzz")).forEach((r, i) => o.push(`        ${i} => b"${rattleBytes(r.name)}",`));
  o.push(`        _ => b"?",`, `    }`, `}`, ``);
  return o.join("\n");
}

export function outputs(rows: Row[]): Map<string, string> {
  return new Map([
    [OUT_CODE, code(rows)],
    [OUT_SPEC, spec(rows)],
    [OUT_SOUND, sound(rows)],
    [OUT_DRIVER, driver(rows)],
  ]);
}

export function main(argv: string[], root: string = ROOT): number {
  if (argv.includes("--outputs")) {
    console.log(JSON.stringify({ table: TABLE, outputs: OUTPUTS }));
    return 0;
  }
  const check = argv.includes("--check");
  const rows = parse(readFileSync(join(root, TABLE), "utf8"));
  let differ = 0;
  for (const [path, text] of outputs(rows)) {
    const full = join(root, path);
    if (check) {
      let now = "";
      try {
        now = readFileSync(full, "utf8");
      } catch {}
      if (now !== text) {
        console.error(`${path}: differs from ${TABLE}; run bun tools/typescript/src/builtins_table.ts`);
        differ++;
      }
    } else writeFileSync(full, text);
  }
  return differ ? 1 : 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
