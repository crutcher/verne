#!/usr/bin/env bun
/**
 * The order in which to retire eval's stand-ins (#2725, the decision on #2065): each builtin that
 * `builtins_audit.tsv` classes a stand-in, with how much of Base's source its retirement needs and how
 * many of Julia's own test programs call it.
 *
 *     bun tools/typescript/src/builtins_rank.ts            the ranking as a Markdown table, and as
 *                                                          build/builtins_audit/rank.tsv
 *
 * What it reads, all measurements, none checked in:
 * - rc1, through `tools/julia/builtins_audit.jl` (inside a 1 GB cap): the methods each stand-in covers and
 *   the functions their lowered code names;
 * - the Base inventory's last measurement, `build/inventory/base/results.tsv` (`tools/typescript/src/inventory.ts
 *   all base`): whether the top-level statement holding each covered method lowers through Verne;
 * - the small prelude's pins (`cli`'s `prelude/base/`): the covered methods it already holds;
 * - `julia_tests.ts rank`'s `build/julia_tests/functions.tsv`: the programs of Julia's tests that call
 *   the function, and the refused ones that reach it;
 * - and its `build/julia_tests/standins.tsv` (#3001): the functions Verne lacks that each stand-in's whole
 *   call chain meets once it, and the other stand-ins, run from Base's source.
 *
 * Each stand-in's columns:
 * - `covers`: the methods (by place) rc1 picks for calls on Verne's values; `prelude`: those the prelude
 *   holds; `lower`: those whose statement lowers now; `refused`: those whose statement doesn't;
 * - `primitives`: the builtins and intrinsics those methods name that Verne lacks, neither a primitive of
 *   builtins.tsv nor a Core name eval's code recognizes (`b"NAME"` in eval's src: `_apply_iterate`,
 *   `apply_type`, a heuristic), and their foreign calls (`ccall NAME`, each an entry of the host
 *   environment, #2473). Retiring the stand-in needs each first;
 * - `functions`: the other Base functions those methods name that Verne has no builtin for, which must
 *   come from Base's source too (one level deep: a measure, not the closure);
 * - `calls`, `reach_refused`: julia_tests programs that call it, and refused programs whose calls reach it;
 * - `chain`: the functions Verne lacks that its whole call chain meets (standins.tsv), nearest first; the
 *   first is the blocker to lift first. `-` when no program's chain reaches the stand-in, so it isn't known.
 *
 * The rank: first the stand-ins whose methods all lower, need no new primitive, and whose whole chain
 * meets nothing Verne lacks (`ready`; #2734 was called ready on one level, and wasn't, #3001), then those
 * whose chain does (`chain`), then those whose methods don't all lower (`lowering`), then those that need
 * a new primitive (`primitives`); within each, more programs first, then fewer functions to load. With no
 * standins.tsv, or a stand-in it doesn't reach, `ready` is the one-level measure and the table says so.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cratePath } from "../lib/crate_dirs.ts";
import { ROOT } from "../lib/toolkit.ts";
import { AUDIT, parseAudit, SCRIPT } from "./builtins_audit.ts";
import { parse as parseTable, TABLE } from "./builtins_table.ts";
import { blocks, sourceFiles } from "./prelude.ts";

export const INVENTORY = "build/inventory/base";
export const FUNCTIONS = "build/julia_tests/functions.tsv";
export const STANDINS = "build/julia_tests/standins.tsv";
export const OUT = "build/builtins_audit/rank.tsv";

/** A method's place (`base/int.jl:88`), and what its lowered code names: `[kind, name]`. */
export type Covered = { at: string; callees: [string, string][] };

/** The Julia side's methods and callees, by key. */
export function readCallees(text: string): Map<string, Covered[]> {
  const out = new Map<string, Covered[]>();
  for (const line of text.split("\n")) {
    const f = line.split("\t");
    if (f[0] === "method") {
      const list = out.get(f[1]!) ?? [];
      if (!list.some((c) => c.at === f[2])) list.push({ at: f[2]!, callees: [] });
      out.set(f[1]!, list);
    } else if (f[0] === "callee") {
      const c = out.get(f[1]!)?.find((m) => m.at === f[2]);
      if (c && !c.callees.some(([k, n]) => k === f[3] && n === f[4])) c.callees.push([f[3]!, f[4]!]);
    }
  }
  return out;
}

/** The inventory's statements: for each file, each statement's first line and whether it lowers, in order. */
export function readInventory(text: string): Map<string, { line: number; lowers: boolean }[]> {
  const out = new Map<string, { line: number; lowers: boolean }[]>();
  for (const l of text.split("\n")) {
    const f = l.split("\t");
    if (f.length < 8) continue;
    const list = out.get(f[0]!) ?? [];
    list.push({ line: Number(f[3]), lowers: f[7] === "lowers" });
    out.set(f[0]!, list);
  }
  for (const list of out.values()) list.sort((a, b) => a.line - b.line);
  return out;
}

/** Whether the statement holding `file:line` lowers (the last statement starting at or above it), or null if unmeasured. */
export function lowers(inv: Map<string, { line: number; lowers: boolean }[]>, at: string): boolean | null {
  const i = at.lastIndexOf(":");
  const list = inv.get(at.slice(0, i));
  if (!list) return null;
  const line = Number(at.slice(i + 1));
  let found: boolean | null = null;
  for (const s of list) {
    if (s.line > line) break;
    found = s.lowers;
  }
  return found;
}

/** The rc1 lines the prelude holds, as `file` → ranges. */
export function preludeRanges(root: string = ROOT): Map<string, [number, number][]> {
  const out = new Map<string, [number, number][]>();
  for (const f of sourceFiles(root)) {
    for (const b of blocks(f, readFileSync(join(root, f), "utf8")).blocks) {
      out.set(b.rc1, [...(out.get(b.rc1) ?? []), [b.from, b.to]]);
    }
  }
  return out;
}

const inPrelude = (ranges: Map<string, [number, number][]>, at: string): boolean => {
  const i = at.lastIndexOf(":");
  const line = Number(at.slice(i + 1));
  return (ranges.get(at.slice(0, i)) ?? []).some(([a, b]) => a <= line && line <= b);
};

/** julia_tests' functions.tsv: for each function, its direct callers and the refused programs that reach it. */
export function readFunctions(text: string): Map<string, { direct: number; refusedReach: number }> {
  const out = new Map<string, { direct: number; refusedReach: number }>();
  for (const l of text.split("\n").slice(1)) {
    const f = l.split("\t");
    if (f.length < 8) continue;
    out.set(f[0]!, { direct: Number(f[3]), refusedReach: Number(f[6]) });
  }
  return out;
}

export type Tier = "ready" | "chain" | "lowering" | "primitives";

/** standins.tsv's rows (julia_tests.ts rank, #3001): each stand-in's chain blockers by key, or null when no program reaches it. */
export function readStandins(text: string): Map<string, string[] | null> {
  const out = new Map<string, string[] | null>();
  for (const l of text.split("\n").slice(1)) {
    const f = l.split("\t");
    if (f.length < 6) continue;
    out.set(f[0]!, f[2] === "-" ? null : f[5] === "-" ? [] : f[5]!.split(","));
  }
  return out;
}
export type Ranked = {
  key: string;
  name: string;
  aliases: string[];
  rc1: string;
  covers: number;
  prelude: number;
  lower: number;
  refused: number;
  unmeasured: number;
  primitives: string[];
  functions: string[];
  calls: number | null;
  reachRefused: number | null;
  /** The chain's blockers, nearest first; null if not measured (no standins.tsv, or no program reaches it). */
  chain: string[] | null;
  tier: Tier;
};

export type Inputs = {
  table: { key: string; name: string; kind: string; aliasOf: string | null }[];
  audit: { key: string; name: string; cls: string; rc1: string }[];
  callees: Map<string, Covered[]>;
  inventory: Map<string, { line: number; lowers: boolean }[]> | null;
  prelude: Map<string, [number, number][]>;
  functions: Map<string, { direct: number; refusedReach: number }> | null;
  /** standins.tsv's chains by key, or null without one. */
  standins?: Map<string, string[] | null> | null;
  /** Core names eval's code recognizes outside the table. */
  known: Set<string>;
};

/** The stand-ins, ranked (the header says how). An alias row (`÷` of `div`) is counted with its target. */
export function rank(inp: Inputs): Ranked[] {
  const prims = new Set(inp.audit.filter((a) => a.cls === "primitive").map((a) => a.name));
  const have = new Set(inp.table.map((t) => t.name));
  const aliasOf = new Map(inp.table.filter((t) => t.aliasOf !== null).map((t) => [t.key, t.aliasOf!]));
  const aliases = new Map<string, string[]>();
  for (const t of inp.table) if (t.aliasOf !== null) aliases.set(t.aliasOf, [...(aliases.get(t.aliasOf) ?? []), t.name]);
  const out: Ranked[] = [];
  for (const a of inp.audit) {
    if (a.cls !== "stand-in" || aliasOf.has(a.key)) continue;
    const ms = inp.callees.get(a.key) ?? [];
    const missing = new Set<string>();
    const fns = new Set<string>();
    let lower = 0;
    let refused = 0;
    let unmeasured = 0;
    let prelude = 0;
    for (const m of ms) {
      if (inPrelude(inp.prelude, m.at)) prelude++;
      const l = inp.inventory ? lowers(inp.inventory, m.at) : null;
      if (l === null) unmeasured++;
      else if (l) lower++;
      else refused++;
      for (const [kind, name] of m.callees) {
        if ((kind === "builtin" || kind === "intrinsic") && !prims.has(name) && !inp.known.has(name)) missing.add(name);
        if (kind === "foreigncall") missing.add(`ccall ${name}`);
        if (kind === "generic") {
          const bare = name.slice(name.lastIndexOf(".", name.length - 2) + 1);
          if (!have.has(bare) && bare !== a.name) fns.add(name);
        }
      }
    }
    const use = inp.functions ? lookupFunction(inp.functions, a.rc1, a.name) : null;
    out.push({
      key: a.key,
      name: a.name,
      aliases: aliases.get(a.key) ?? [],
      rc1: a.rc1,
      covers: ms.length,
      prelude,
      lower,
      refused,
      unmeasured,
      primitives: [...missing].sort(),
      functions: [...fns].sort(),
      calls: inp.functions ? use?.direct ?? 0 : null,
      reachRefused: inp.functions ? use?.refusedReach ?? 0 : null,
      chain: inp.standins?.get(a.key) ?? null,
      tier: missing.size > 0 ? "primitives" : refused + unmeasured > 0 ? "lowering" : (inp.standins?.get(a.key)?.length ?? 0) > 0 ? "chain" : "ready",
    });
  }
  const order: Record<Tier, number> = { ready: 0, chain: 1, lowering: 2, primitives: 3 };
  return out.sort(
    (x, y) =>
      order[x.tier] - order[y.tier] ||
      (y.calls ?? 0) - (x.calls ?? 0) ||
      x.functions.length - y.functions.length ||
      x.primitives.length - y.primitives.length ||
      x.key.localeCompare(y.key),
  );
}

/** A function's row in functions.tsv, by the names julia_tests gives (`Base.+`, `+`). */
function lookupFunction(fns: Map<string, { direct: number; refusedReach: number }>, owner: string, name: string) {
  for (const n of [`${owner}.${name}`, `Base.${name}`, `Core.${name}`, name]) {
    const got = fns.get(n);
    if (got) return got;
  }
  return null;
}

export function renderTsv(rows: Ranked[]): string {
  const head = "rank\tkey\tname\ttier\tcovers\tprelude\tlower\trefused\tunmeasured\tprimitives\tfunctions\tcalls\treach_refused\tchain";
  return [
    head,
    ...rows.map((r, i) =>
      [i + 1, r.key, [r.name, ...r.aliases].join(" "), r.tier, r.covers, r.prelude, r.lower, r.refused, r.unmeasured, r.primitives.join(",") || "-", r.functions.join(",") || "-", r.calls ?? "-", r.reachRefused ?? "-", r.chain === null ? "-" : r.chain.join(",") || "none"].join("\t"),
    ),
    "",
  ].join("\n");
}

const code = (s: string) => "`" + s.replaceAll("|", "\\|") + "`";

export function markdown(rows: Ranked[], limit = rows.length): string {
  const lines = [
    "| # | Stand-in | Tier | Methods (prelude / lower / refused) | Primitives Verne lacks | Base functions it names, not in Verne | Its whole chain lacks (first) | Programs calling | Refused programs reaching |",
    "|---:|---|---|---|---|---|---|---:|---:|",
  ];
  rows.slice(0, limit).forEach((r, i) => {
    const prims = r.primitives.length === 0 ? "none" : r.primitives.slice(0, 6).map(code).join(", ") + (r.primitives.length > 6 ? `, +${r.primitives.length - 6}` : "");
    const fns = r.functions.length === 0 ? "none" : `${r.functions.length}: ` + r.functions.slice(0, 4).map((f) => code(f.replace(/^Base\./, ""))).join(", ") + (r.functions.length > 4 ? ", …" : "");
    const um = r.unmeasured > 0 ? ` (+${r.unmeasured} unmeasured)` : "";
    const chain = r.chain === null ? "not measured" : r.chain.length === 0 ? "none" : `${r.chain.length} (${code(r.chain[0]!.replace(/^Base\./, ""))})`;
    lines.push(`| ${i + 1} | ${[r.name, ...r.aliases].map(code).join(" ")} | ${r.tier} | ${r.covers} (${r.prelude} / ${r.lower} / ${r.refused})${um} | ${prims} | ${fns} | ${chain} | ${r.calls ?? "?"} | ${r.reachRefused ?? "?"} |`);
  });
  return lines.join("\n");
}

/** The Core names eval's code matches by bytes (`b"_apply_iterate"`). */
function knownNames(): Set<string> {
  const dir = join(ROOT, cratePath("eval"), "src");
  const out = new Set<string>();
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".rt"))) {
    for (const m of readFileSync(join(dir, f), "utf8").matchAll(/b"([A-Za-z_][A-Za-z0-9_!]*)"/g)) out.add(m[1]!);
  }
  return out;
}

function main(args: string[]): number {
  if (args.length !== 0) {
    console.error("usage: builtins_rank.ts");
    return 2;
  }
  const cmd = [join(ROOT, "tools/shell/probe.sh"), "--mem", "1G", join(ROOT, "tools/shell/julia_probe.sh"), join(ROOT, SCRIPT), join(ROOT, TABLE)];
  const r = spawnSync(cmd[0]!, cmd.slice(1), { cwd: ROOT, encoding: "utf8", timeout: 600_000 });
  if (r.error !== undefined || r.status !== 0) {
    console.error(`${SCRIPT} failed (${r.status}): ${(r.stderr ?? "").trim()}`);
    return 1;
  }
  const inv = join(ROOT, INVENTORY, "results.tsv");
  const fns = join(ROOT, FUNCTIONS);
  if (!existsSync(inv)) console.error(`note: no ${INVENTORY}/results.tsv: run bun tools/typescript/src/inventory.ts all base for the lowering columns`);
  if (!existsSync(fns)) console.error(`note: no ${FUNCTIONS}: run julia_tests.ts run, then rank, for the program columns`);
  const sts = join(ROOT, STANDINS);
  if (!existsSync(sts)) console.error(`note: no ${STANDINS}: \`ready\` is measured one level deep; julia_tests.ts rank writes the whole chains (#3001)`);
  const rows = rank({
    table: parseTable(readFileSync(join(ROOT, TABLE), "utf8")),
    audit: parseAudit(readFileSync(join(ROOT, AUDIT), "utf8")),
    callees: readCallees(r.stdout),
    inventory: existsSync(inv) ? readInventory(readFileSync(inv, "utf8")) : null,
    prelude: preludeRanges(),
    functions: existsSync(fns) ? readFunctions(readFileSync(fns, "utf8")) : null,
    standins: existsSync(sts) ? readStandins(readFileSync(sts, "utf8")) : null,
    known: knownNames(),
  });
  mkdirSync(join(ROOT, "build/builtins_audit"), { recursive: true });
  writeFileSync(join(ROOT, OUT), renderTsv(rows));
  const meta = join(ROOT, INVENTORY, "meta.json");
  if (existsSync(meta)) {
    const m = JSON.parse(readFileSync(meta, "utf8"));
    console.log(`Lowering from the Base inventory measured ${m.measured} with Verne at \`${m.verne}\`.\n`);
  }
  console.log(markdown(rows));
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
