#!/usr/bin/env bun
/**
 * eval's builtins, each classed against rc1 (#2725, the maintainer's decision on #2065): a **primitive**
 * is what rc1 has no Julia source for, a Core builtin (`isa(f, Core.Builtin)`) or an intrinsic
 * (`isa(f, Core.IntrinsicFunction)`); a **stand-in** is a generic function whose methods rc1 defines in
 * Julia (`+`, `print`, `parse`, constructors such as `Int64(x)`). A stand-in runs until Base's own source
 * for it loads (the prelude, #2065) and passes the same conformance programs and difftests; then it is
 * retired. New builtins are primitives; a new stand-in needs a stated reason (eval's README, "Primitives
 * and stand-ins").
 *
 *     bun tools/typescript/src/builtins_audit.ts           write crates/verne/eval/builtins_audit.tsv from
 *                                                          builtins.tsv and the reference Julia
 *     bun tools/typescript/src/builtins_audit.ts --check   check, with no Julia, that every row of builtins.tsv
 *                                                          has its class, in order, and each stand-in a reason
 *
 * The audit table has one row per row of builtins.tsv, in its order:
 *
 *     key   name   class   rc1   methods   covers   sources   reason
 *
 * - `class` is `primitive` or `stand-in`; `rc1` is what the name is in rc1: `Core.Builtin`,
 *   `Core.IntrinsicFunction`, or the module whose generic function it is (`Base`, `Core`, `Base.Unicode`).
 * - `methods` is how many methods rc1's function has in all; `covers`, how many of them rc1 picks for
 *   calls on the values Verne has (`tools/julia/builtins_audit.jl` says which values); `sources` is where
 *   those are, in rc1's `share/julia`, grouped by file: `base/int.jl:88,1098;base/bool.jl:140`. A
 *   primitive's `covers` and `sources` are `-`.
 * - `reason` is the one column written by hand, and the writer keeps it: why a stand-in is one, `-` for a
 *   primitive. A row the writer hasn't seen gets `?`, and `--check` fails until the row says why. The
 *   stand-ins held before the audit say `before #2725`.
 * - A stand-in whose row leaves builtins.tsv because Base's own source now gives its methods (#2748) stays,
 *   after the table's rows, as `retired`: the writer keeps its other columns as they were last written and
 *   gives it the reason `?` until the row says which issue retired it and which of the prelude's blocks
 *   holds its methods.
 *
 * Every column but `reason` is a function of builtins.tsv and rc1, so `generated.ts --check` reruns the
 * writer (keyed: only when either changes) and fails on a stale class; `--check`, a static presubmit step,
 * fails on a row with no class or no reason. The Julia runs inside a 1 GB cap (`tools/shell/probe.sh`).
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cratePath } from "../lib/crate_dirs.ts";
import { ROOT } from "../lib/toolkit.ts";
import { parse as parseTable, TABLE } from "./builtins_table.ts";

export const AUDIT = `${cratePath("eval")}/builtins_audit.tsv`;
export const SCRIPT = "tools/julia/builtins_audit.jl";
export const HEADER = "key\tname\tclass\trc1\tmethods\tcovers\tsources\treason";
/** The reason the stand-ins held before the audit give. */
export const BEFORE = "before #2725";
/** What the writer gives a stand-in it hasn't seen, which `--check` refuses. */
export const UNSTATED = "?";

/** One row of the audit table. */
export type Audit = {
  key: string;
  name: string;
  cls: "primitive" | "stand-in" | "retired";
  rc1: string;
  methods: number;
  covers: number | null;
  sources: string;
  reason: string;
  line: number;
};

/** What the Julia side says of one row: its kind in rc1, owner, method count, and the methods it covers. */
export type Probe = { key: string; name: string; kind: string; owner: string; methods: number; covered: string[] };

/** The Julia side's lines (`tools/julia/builtins_audit.jl`'s header), by key, in order. */
export function readProbe(text: string): Probe[] {
  const out: Probe[] = [];
  const byKey = new Map<string, Probe>();
  for (const line of text.split("\n")) {
    if (line === "") continue;
    const f = line.split("\t");
    if (f[0] === "row") {
      const p: Probe = { key: f[1]!, name: f[2]!, kind: f[3]!, owner: f[4]!, methods: Number(f[5]), covered: [] };
      out.push(p);
      byKey.set(p.key, p);
    } else if (f[0] === "method") {
      byKey.get(f[1]!)?.covered.push(f[2]!);
    }
  }
  return out;
}

/** `base/int.jl:88`, … grouped by file, files and lines in order: `base/bool.jl:140,145;base/int.jl:88`. */
export function groupSources(at: string[]): string {
  const byFile = new Map<string, Set<number>>();
  for (const a of at) {
    const i = a.lastIndexOf(":");
    const file = a.slice(0, i);
    if (!byFile.has(file)) byFile.set(file, new Set());
    byFile.get(file)!.add(Number(a.slice(i + 1)));
  }
  return [...byFile.keys()]
    .sort()
    .map((f) => `${f}:${[...byFile.get(f)!].sort((a, b) => a - b).join(",")}`)
    .join(";");
}

/**
 * The audit rows the probe gives, each keeping the reason `old` has for its key; then the retired rows:
 * `old`'s retired rows and stand-ins that are no longer rows of the table, in their order, each a stand-in
 * newly retired with the reason `?`.
 */
export function audit(probe: Probe[], old: Map<string, string>, oldRows: Audit[] = []): Audit[] {
  const live = probe.map((p, i) => {
    if (p.kind === "missing") throw new Error(`${TABLE}: ${p.key} (${p.name}) names nothing in rc1: a builtin is a primitive of rc1's or stands in for one of its functions`);
    const prim = p.kind === "builtin" || p.kind === "intrinsic";
    const kept = old.get(p.key);
    return {
      key: p.key,
      name: p.name,
      cls: prim ? "primitive" : "stand-in",
      rc1: p.kind === "builtin" ? "Core.Builtin" : p.kind === "intrinsic" ? "Core.IntrinsicFunction" : p.owner,
      methods: p.methods,
      covers: prim ? null : p.covered.length,
      sources: prim ? "-" : groupSources(p.covered) || "-",
      reason: prim ? "-" : kept === undefined || kept === "-" ? UNSTATED : kept,
      line: i + 2,
    } as Audit;
  });
  const keys = new Set(probe.map((p) => p.key));
  const gone = oldRows
    .filter((r) => !keys.has(r.key) && r.cls !== "primitive")
    .map((r, i) => ({ ...r, cls: "retired" as const, reason: r.cls === "retired" ? r.reason : UNSTATED, line: live.length + i + 2 }));
  return [...live, ...gone];
}

export function render(rows: Audit[]): string {
  const lines = rows.map((r) => [r.key, r.name, r.cls, r.rc1, r.methods, r.covers ?? "-", r.sources, r.reason].join("\t"));
  return [HEADER, ...lines, ""].join("\n");
}

/** The audit table's rows; throws on a malformed one, naming its line. */
export function parseAudit(text: string): Audit[] {
  const lines = text.split("\n");
  if (lines[0] !== HEADER) throw new Error(`${AUDIT}:1: the header must be: ${HEADER.replaceAll("\t", " ")}`);
  const out: Audit[] = [];
  lines.slice(1).forEach((l, i) => {
    const n = i + 2;
    if (l === "") return;
    const f = l.split("\t");
    if (f.length !== 8) throw new Error(`${AUDIT}:${n}: expected 8 tab-separated fields, found ${f.length}`);
    const [key, name, cls, rc1, methods, covers, sources, reason] = f as [string, string, string, string, string, string, string, string];
    if (cls !== "primitive" && cls !== "stand-in" && cls !== "retired") throw new Error(`${AUDIT}:${n}: class is primitive, stand-in or retired, not ${JSON.stringify(cls)}`);
    out.push({ key, name, cls, rc1, methods: Number(methods), covers: covers === "-" ? null : Number(covers), sources, reason, line: n });
  });
  return out;
}

/** What is wrong with the audit table against builtins.tsv's rows (key and name, in order); empty if nothing. */
export function problems(table: { key: string; name: string }[], all: Audit[]): string[] {
  const out: string[] = [];
  const fix = "rerun `bun tools/typescript/src/builtins_audit.ts`";
  const rows = all.filter((r) => r.cls !== "retired");
  const tableKeys = new Set(table.map((t) => t.key));
  const firstRetired = all.findIndex((r) => r.cls === "retired");
  for (const [i, r] of all.entries()) {
    if (r.cls !== "retired") {
      if (firstRetired >= 0 && i > firstRetired) out.push(`${AUDIT}:${r.line}: ${r.key} comes after a retired row: the retired rows follow the table's: ${fix}`);
      continue;
    }
    if (tableKeys.has(r.key)) out.push(`${AUDIT}:${r.line}: ${r.key} (${r.name}) is retired but is still a row of ${TABLE}: ${fix}`);
    if (r.reason === UNSTATED || r.reason === "-" || r.reason.trim() === "") {
      out.push(`${AUDIT}:${r.line}: ${r.key} (${r.name}) is retired: say in its reason column which issue retired it and which of the prelude's blocks (crates/verne/lower/prelude/) holds rc1's methods for it`);
    }
  }
  for (let i = 0; i < Math.max(table.length, rows.length); i++) {
    const t = table[i];
    const r = rows[i];
    if (t === undefined) {
      out.push(`${AUDIT}:${r!.line}: ${r!.key} isn't a row of ${TABLE}: ${fix}`);
      break;
    }
    if (r === undefined || r.key !== t.key || r.name !== t.name) {
      out.push(`${AUDIT}: ${TABLE}'s row ${i + 1}, ${t.key} (${t.name}), has no class${r ? ` (row ${r.line} is ${r.key} (${r.name}))` : ""}: ${fix}`);
      break;
    }
  }
  for (const r of rows) {
    const primitive = r.rc1 === "Core.Builtin" || r.rc1 === "Core.IntrinsicFunction";
    if ((r.cls === "primitive") !== primitive) out.push(`${AUDIT}:${r.line}: ${r.key} is ${r.rc1} in rc1, so it is ${primitive ? "a primitive" : "a stand-in"}, not ${r.cls}: ${fix}`);
    if (r.cls === "primitive" && r.reason !== "-") out.push(`${AUDIT}:${r.line}: ${r.key} is a primitive, which needs no reason: give \`-\``);
    if (r.cls === "stand-in" && (r.reason === UNSTATED || r.reason === "-" || r.reason.trim() === "")) {
      out.push(`${AUDIT}:${r.line}: ${r.key} (${r.name}) is a stand-in for rc1's ${r.rc1}.${r.name}, whose methods are Julia source: new builtins are primitives, so say in its reason column why this one stands in, with its issue (eval's README, "Primitives and stand-ins")`);
    }
  }
  return out;
}

/** The Julia side's output for the table at `table`, run in the reference Julia inside a 1 GB cap. */
function runProbe(table: string): string {
  const cmd = [join(ROOT, "tools/shell/probe.sh"), "--mem", "1G", join(ROOT, "tools/shell/julia_probe.sh"), join(ROOT, SCRIPT), table];
  const r = spawnSync(cmd[0]!, cmd.slice(1), { cwd: ROOT, encoding: "utf8", timeout: 600_000 });
  if (r.error !== undefined || r.status !== 0) throw new Error(`${SCRIPT} failed (${r.status}): ${(r.stderr ?? "").trim().split("\n").slice(-5).join("\n")}`);
  return r.stdout;
}

/** The checked-in audit table's rows. */
function oldRows(): Audit[] {
  const path = join(ROOT, AUDIT);
  return existsSync(path) ? parseAudit(readFileSync(path, "utf8")) : [];
}

function main(args: string[]): number {
  if (args.length === 1 && args[0] === "--check") {
    const table = parseTable(readFileSync(join(ROOT, TABLE), "utf8"));
    const path = join(ROOT, AUDIT);
    if (!existsSync(path)) {
      console.error(`${AUDIT} is missing: run \`bun tools/typescript/src/builtins_audit.ts\``);
      return 1;
    }
    const all = parseAudit(readFileSync(path, "utf8"));
    const bad = problems(table, all);
    for (const p of bad) console.error(p);
    if (bad.length > 0) return 1;
    const rows = all.filter((r) => r.cls !== "retired");
    const stand = rows.filter((r) => r.cls === "stand-in").length;
    console.log(`builtins_audit.ts: ${rows.length} builtins classed, ${rows.length - stand} primitives and ${stand} stand-ins, each with its reason; ${all.length - rows.length} retired`);
    return 0;
  }
  if (args.length !== 0) {
    console.error("usage: builtins_audit.ts [--check]");
    return 2;
  }
  const old = oldRows();
  const rows = audit(readProbe(runProbe(join(ROOT, TABLE))), new Map(old.map((r) => [r.key, r.reason])), old);
  writeFileSync(join(ROOT, AUDIT), render(rows));
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
