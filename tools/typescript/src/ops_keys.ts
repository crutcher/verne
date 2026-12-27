#!/usr/bin/env bun
/**
 * Writes eval's builtin operations by key, never by number (#1766): rewrites what tests an operation with a
 * literal number into the generated `is_KEY` and `OP_KEY` (`crates/verne/eval/src/ops.rt`, `specs/Ops.antt`),
 * and renames the proof steps that the old tests named after the number.
 *
 *     bun tools/typescript/src/ops_keys.ts            what it would change, line by line
 *     bun tools/typescript/src/ops_keys.ts --write    change it in the working tree
 *     bun tools/typescript/src/ops_keys.ts --check    exit 1 if anything is left to change (presubmit)
 *
 * Run it after rebasing a branch over #1766's layers: it rewrites what the branch added the old way and
 * leaves what is already by key alone, so a second run changes nothing.
 *
 * - Code (`src/builtins.rt`): `o == N` is `ops::is_KEY(o)`, and `o` compared by `<`, `<=`, `>` or `>=` with a
 *   number is compared with `ops::OP_KEY` (`ops::INTRINSIC_BASE` for 1000). `o` is the operation in every
 *   function there but the float intrinsics' helpers (`INDEXED`). `o == 0`, no builtin, stays.
 * - Spec (`specs/Builtins.antt`): `eqb X N` is `ops.is_KEY X`, and `leb`/`ltb` with a number take
 *   `ops.OP_KEY`, where X is `o`, `(op_of name)`, or `k` in a definition named `…_op`.
 * - Proofs (`proofs/`): a step named `o-eqN` is `is_KEY` (`if-o-eq31` → `if-is_tuple`,
 *   `returns-then-o-eq84` → `returns-then-is_string_ctor`), as the code's tests now name them.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cratePath } from "../lib/crate_dirs.ts";
import { ROOT } from "../lib/toolkit.ts";
import { INTRINSIC_BASE, parse, TABLE } from "./builtins_table.ts";

const EVAL = cratePath("eval");

/** The float and overflow-checking intrinsics' helpers, whose `o` is an intrinsic's index (its operation less `INTRINSIC_BASE`,
 * #2376), not an operation: left as they are. */
export const INDEXED = new Set(["intrinsic", "intrinsic_arity", "float1", "float2", "intrinsic_one", "intrinsic_two", "intrinsic_three", "interp_one", "interp_two", "interp_three", "checked_code", "checked_signed", "checked_pair", "checked_args", "checked_two"]);

/** Each operation's key, by its number: the table's `op` and `intrinsic` rows. */
export function keysOf(tsv: string): Map<number, string> {
  const m = new Map<number, string>();
  for (const r of parse(tsv)) if (r.kind !== "alias") m.set(r.op, r.key);
  return m;
}

/** Rewrites each line by `f`, with the name of the definition it is in (found by `start`), but not the
 * lines of an `INDEXED` one. */
function byDefinition(text: string, start: RegExp, f: (line: string, name: string) => string): string {
  let name = "";
  return text
    .split("\n")
    .map((l) => {
      const m = start.exec(l);
      if (m) name = m[1] ?? "";
      return INDEXED.has(name) ? l : f(l, name);
    })
    .join("\n");
}

class Keys {
  constructor(
    readonly keys: Map<number, string>,
    readonly where: string,
  ) {}
  key(n: string): string {
    const k = this.keys.get(Number(n));
    if (k === undefined) throw new Error(`${this.where}: ${n} is no operation's number`);
    return k;
  }
  /** An order test's bound: the intrinsics' first is `INTRINSIC_BASE`. */
  bound(n: string, prefix: string): string {
    return Number(n) === INTRINSIC_BASE ? `${prefix}INTRINSIC_BASE` : `${prefix}OP_${this.key(n).toUpperCase()}`;
  }
}

/** Code: `o`'s tests by number, by key. */
export function rewriteCode(text: string, keys: Map<number, string>, where = "code"): string {
  const k = new Keys(keys, where);
  return byDefinition(text, /\bfn ([a-z_0-9]+)/, (l) =>
    l
      .replace(/\(o == ([1-9]\d*)\)/g, (_, n: string) => `ops::is_${k.key(n)}(o)`)
      .replace(/\bo == ([1-9]\d*)\b/g, (_, n: string) => `ops::is_${k.key(n)}(o)`)
      .replace(/\b([1-9]\d*) (<=|<) o\b/g, (_, n: string, op: string) => `${k.bound(n, "ops::")} ${op} o`)
      .replace(/\bo (<=|<|>=|>) ([1-9]\d*)\b/g, (_, op: string, n: string) => `o ${op} ${k.bound(n, "ops::")}`),
  );
}

/** Spec: tests of `o`, `(op_of name)` and an `…_op` definition's `k` by number, by key. */
export function rewriteSpec(text: string, keys: Map<number, string>, where = "spec"): string {
  const k = new Keys(keys, where);
  const test = (s: string, x: string): string =>
    s
      .replace(new RegExp(String.raw`\beqb ${x} ([1-9]\d*)\b`, "g"), (_, v: string, n: string) => `ops.is_${k.key(n)} ${v}`)
      .replace(new RegExp(String.raw`\b(leb|ltb) ([1-9]\d*) ${x}`, "g"), (_, f: string, n: string, v: string) => `${f} ${k.bound(n, "ops.")} ${v}`)
      .replace(new RegExp(String.raw`\b(leb|ltb) ${x} ([1-9]\d*)\b`, "g"), (_, f: string, v: string, n: string) => `${f} ${v} ${k.bound(n, "ops.")}`);
  return byDefinition(text, /^(?:abbrev |unfoldable )?pub ([a-z_0-9]+) :/, (l, name) => {
    const s = test(l, String.raw`(o|\(op_of name\))`);
    // A definition named `…_op` takes its operation as `k`.
    return /_op$/.test(name) ? test(s, String.raw`(k)`) : s;
  });
}

/** `call_inner`'s tests that were named after `o` alone, by their place (#1766): `print`'s and `println`'s,
 * now `is_println(o) | is_print(o)`, then `widths_op(o)` and `conversion_op(o)`, which were ranges. */
const CALL_INNER: [RegExp, string][] = [
  [/(?<=[-.])o-o-2\b/g, "widths_op"],
  [/(?<=[-.])o-o-3\b/g, "conversion_op"],
  [/(?<=[-.])o-o\b(?!-\d)/g, "is_println-is_print"],
];

/** Proofs: steps named after `o == N`, by key; and `call_inner`'s steps named by place, by what they test. */
export function rewriteProof(text: string, keys: Map<number, string>, where = "proof"): string {
  const k = new Keys(keys, where);
  const inner = (s: string): string => CALL_INNER.reduce((t, [re, to]) => t.replace(re, to), s);
  return byDefinition(text, /^pub ([a-z_0-9-]+)/, (l, name) => {
    let s = l.replace(/(?<=[-.])o-eq([1-9]\d*)\b/g, (_, n: string) => `is_${k.key(n)}`);
    s = s.replace(/\bbuiltins-call_inner-[a-z_0-9-]+/g, inner);
    return name.startsWith("builtins-call_inner-") ? inner(s) : s;
  });
}

type Job = { path: string; rewrite: (text: string, keys: Map<number, string>, where: string) => string };

/** The files it rewrites, from `root`. */
export function jobs(root: string = ROOT): Job[] {
  const proofs = readdirSync(join(root, EVAL, "proofs"))
    .filter((f) => f.endsWith(".antt") && f !== "TableSound.antt")
    .sort()
    .map((f) => ({ path: `${EVAL}/proofs/${f}`, rewrite: rewriteProof }));
  return [{ path: `${EVAL}/src/builtins.rt`, rewrite: rewriteCode }, { path: `${EVAL}/specs/Builtins.antt`, rewrite: rewriteSpec }, ...proofs];
}

export function main(argv: string[], root: string = ROOT): number {
  const write = argv.includes("--write");
  const check = argv.includes("--check");
  const keys = keysOf(readFileSync(join(root, TABLE), "utf8"));
  let changed = 0;
  for (const j of jobs(root)) {
    const full = join(root, j.path);
    const before = readFileSync(full, "utf8");
    const after = j.rewrite(before, keys, j.path);
    if (after === before) continue;
    const a = before.split("\n");
    const b = after.split("\n");
    const lines = a.flatMap((l, i) => (l === b[i] ? [] : [i]));
    changed += lines.length;
    console.log(`${j.path}: ${lines.length} line${lines.length === 1 ? "" : "s"} ${write ? "rewritten" : "to rewrite"}`);
    if (!write && !check) for (const i of lines) console.log(`  ${i + 1}: ${b[i]?.trim()}`);
    if (write) writeFileSync(full, after);
  }
  if (check && changed > 0) {
    console.error(`ops_keys: ${changed} line(s) test an operation by its number: run bun tools/typescript/src/ops_keys.ts --write (#1766)`);
    return 1;
  }
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
