#!/usr/bin/env bun
/**
 * Corpus scans (#4097): a query's sites over the lowered corpus, counted by library and set, with their
 * reach through the corpus's static call edges. See DOC.
 *
 * Tests: `scan.test.ts` (parsing the driver's answers, the report, on stand-in data).
 */
import { spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync, writeSync } from "node:fs";
import { join } from "node:path";
import { FOREIGN, BUILD as INVENTORY, MODULE, packageOf, type Root, ROOTS } from "../lib/inventory.ts";
import { writeErr, writeOut } from "../lib/output.ts";
import { byCodePoint, ROOT, splitLines } from "../lib/toolkit.ts";
import { realEnv } from "./inventory.ts";

export const DOC = `Corpus scans (#4097): where a query holds in the lowered corpus, and how much code reaches it.

    bun tools/typescript/src/scan.ts run ROOT...       each statement of build/inventory/ROOT/stmts.tsv
                                                       (\`inventory.ts sources\` and \`split\` make it)
                                                       through the scan driver, lowered as the inventory's
                                                       \`measure\` lowers it: build/scan/ROOT/codes.jsonl, a
                                                       code a line, and build/scan/ROOT/stmts.tsv, each
                                                       statement's outcome
    bun tools/typescript/src/scan.ts report QUERY      the query's table from every root scanned: sites per
                                                       library and per set, the bodies that call a body with
                                                       a site, and the coverage denominator; JSON on
                                                       standard output, or --json FILE and --tsv FILE

The driver is \`bazel-bin\`'s \`crates/verne/passes/scan/scan_driver_unproved\` (build it first), or
\`--driver PATH\`. Its queries are \`passes\`' analyses, run on each code's \`XCode\` (\`scan_driver_unproved\`
answers \`queries\` with their names; today \`tail\`, \`passes::tail_sites\`). A library is \`Base\` (the set
\`base\`) or a stdlib package (the set \`stdlib\`), as the console's coverage names them (#4011, #4026).

Reach is by name: a call whose callee is a global, or an SSA value holding one, is an edge to every
corpus body that \`define_method\` gives that name, in any module. It counts too much where methods of
one name differ (dispatch is not modelled) and misses every call whose callee is known only at run time
(a closure, an argument, a value: \`dynamic\` in the table), every call into a code that doesn't lower, and
code that runs from a statement the scan stopped before. Every count says what it is out of.`;

const DRIVER = join(ROOT, "bazel-bin/crates/verne/passes/scan/scan_driver_unproved");
export const OUT = join(ROOT, "build/scan");

/** One lowered code, as the scan driver summarizes it. */
export interface Code {
  file: string;
  /** The statement's id in stmts.tsv. */
  stmt: string;
  kind: "top" | "body";
  /** The function `define_method` names it by; "" for a top-level code or a closure's method. */
  name: string;
  stmts: number;
  /** Calls whose callee is known only at run time. */
  dynamic: number;
  /** Its `unreachable` statements: lowering's refusal stub. */
  refused: number;
  /** Each query's sites, statements from 1. */
  sites: Record<string, number[]>;
  /** Each site's static callee, `MODULE.NAME`, or "" for a site that is no call or whose callee is dynamic. */
  targets: Record<string, string[]>;
  /** Static callees, `MODULE.NAME`. */
  calls: string[];
}

const unhex = (h: string) => Buffer.from(h, "hex").toString("utf8");

/** `MODULE:NAME` (the name in hex) as `MODULE.NAME`. */
function callee(c: string): string {
  const [m = "", n = ""] = c.split(":");
  return `${m}.${unhex(n)}`;
}

/** The codes of one `scan` answer (the driver's hex line): `null` for `error`, `none`, an `error` line
 * in the text (a statement that didn't lower), or a line that doesn't read. */
export function parseScan(line: string, file: string, stmt: string): Code[] | null {
  if (line === "error" || line === "none" || line === "unknown" || line === "" || !/^[0-9a-f]+$/.test(line)) return null;
  const out: Code[] = [];
  for (const l of splitLines(unhex(line))) {
    if (l === "") continue;
    if (l === "error") return null;
    const w = l.split(" ");
    const [kind, name, stmts, dynamic, refused] = w;
    if ((kind !== "top" && kind !== "body") || name === undefined || stmts === undefined || dynamic === undefined || refused === undefined) return null;
    const sites: Record<string, number[]> = {};
    const targets: Record<string, string[]> = {};
    let calls: string[] = [];
    for (const f of w.slice(5)) {
      const eq = f.indexOf("=");
      const [k, v] = [f.slice(0, eq), f.slice(eq + 1)];
      if (k === "calls") {
        calls = v === "-" ? [] : v.split(",").map(callee);
      } else {
        const each = v === "-" ? [] : v.split(",").map((x) => x.split("@"));
        sites[k] = each.map(([p = ""]) => Number(p));
        targets[k] = each.map(([, c]) => (c === undefined ? "" : callee(c)));
      }
    }
    out.push({ file, stmt, kind, name: name === "-" ? "" : unhex(name), stmts: Number(stmts), dynamic: Number(dynamic), refused: Number(refused), sites, targets, calls });
  }
  return out;
}

/** A library's name and its sets, as the console names them (#4026). */
export function libraryOf(root: Root, file: string): { name: string; sets: string[] } {
  return root === "base" ? { name: "Base", sets: ["base"] } : { name: packageOf(file), sets: [root] };
}

/** The callee's name without its module: reach is by name (DOC). */
const bare = (call: string) => call.slice(call.indexOf(".") + 1);

/** What one statement of stmts.tsv came to: `lowers` as the inventory counts it (no `unreachable` in its
 * codes, no foreign call in its forms), `refused` (lowered, with a refusal stub or a foreign call: its codes
 * are scanned, in part), `error` (no code) or `timeout`. */
export type Outcome = "lowers" | "refused" | "error" | "timeout";

/** A statement's outcome from its scan and its forms (stmts.tsv's last column). */
export function outcomeOf(codes: Code[] | null, timedOut: boolean, forms: string): Outcome {
  if (timedOut) return "timeout";
  if (codes === null) return "error";
  const foreign = forms.split(/\s+/).some((t) => FOREIGN.has(t));
  return foreign || codes.some((c) => c.refused > 0) ? "refused" : "lowers";
}

export interface Scanned {
  root: Root;
  /** Each statement measured (`head:module` ones are measured by their body's): file, id, outcome. */
  stmts: [string, string, Outcome][];
  codes: Code[];
}

interface Tally {
  statements: number;
  /** Statements that lower as the inventory counts them, and those that lower with a refusal. */
  lowers: number;
  refused: number;
  codes: number;
  bodies: number;
  xstmts: number;
  sites: number;
  /** Codes with a site, and bodies with one. */
  site_codes: number;
  site_bodies: number;
  /** Codes (top-level and bodies) that call, by name, a body with a site; and such calls. */
  callers: number;
  caller_calls: number;
  /** Codes that reach a body with a site through any chain of named calls. */
  reach: number;
  calls: number;
  dynamic: number;
  /** Static calls to a name some corpus body has. */
  resolved: number;
  /** Sites whose callee is dynamic (or that are no call). */
  dynamic_sites: number;
  /** Sites that call the code's own name (self-recursion), and the bodies with one. */
  self_sites: number;
  self_bodies: number;
  /** Sites whose callee's name is in the code's name's cycle of tail calls (self or mutual), and the bodies with one. */
  cycle_sites: number;
  cycle_bodies: number;
}

const tally = (): Tally => ({
  statements: 0, lowers: 0, refused: 0, codes: 0, bodies: 0, xstmts: 0, sites: 0, site_codes: 0, site_bodies: 0,
  callers: 0, caller_calls: 0, reach: 0, calls: 0, dynamic: 0, resolved: 0,
  dynamic_sites: 0, self_sites: 0, self_bodies: 0, cycle_sites: 0, cycle_bodies: 0,
});

export interface Report {
  query: string;
  measured: string;
  verne: string;
  /** The denominator: statements measured, those that lowered, and their codes. */
  coverage: Tally;
  sets: (Tally & { id: string; libraries: number })[];
  libraries: (Tally & { name: string; sets: string[] })[];
  /** The names with a site, by how many codes call them. */
  top: { name: string; bodies: number; sites: number; callers: number }[];
  /** The cycles of tail calls between names (strongly connected, more than one name), largest first. */
  cycles: string[][];
  missed: string[];
}

/** The strongly connected components of a graph of names (Tarjan's, without recursion). */
export function components(edges: Map<string, Set<string>>): string[][] {
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const on = new Set<string>();
  const stack: string[] = [];
  const out: string[][] = [];
  let next = 0;
  const nodes = [...edges.keys()].sort(byCodePoint);
  for (const root of nodes) {
    if (index.has(root)) continue;
    const work: [string, string[]][] = [];
    const enter = (v: string) => {
      index.set(v, next);
      low.set(v, next);
      next += 1;
      stack.push(v);
      on.add(v);
      work.push([v, [...(edges.get(v) ?? [])].sort(byCodePoint)]);
    };
    enter(root);
    while (work.length > 0) {
      const [v, rest] = work[work.length - 1]!;
      const w = rest.shift();
      if (w !== undefined) {
        if (!index.has(w)) enter(w);
        else if (on.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!));
        continue;
      }
      work.pop();
      if (work.length > 0) {
        const u = work[work.length - 1]![0];
        low.set(u, Math.min(low.get(u)!, low.get(v)!));
      }
      if (low.get(v) === index.get(v)) {
        const c: string[] = [];
        for (;;) {
          const x = stack.pop()!;
          on.delete(x);
          c.push(x);
          if (x === v) break;
        }
        out.push(c.sort(byCodePoint));
      }
    }
  }
  return out;
}

/** The query's report over every root scanned. */
export function report(query: string, scans: Scanned[], measured: string, verne: string): Report {
  const codes = scans.flatMap((s) => s.codes.map((c) => ({ c, lib: libraryOf(s.root, c.file) })));
  const named = new Map<string, Code[]>();
  for (const { c } of codes) if (c.kind === "body" && c.name !== "") named.set(c.name, [...(named.get(c.name) ?? []), c]);
  const has = (c: Code) => (c.sites[query]?.length ?? 0) > 0;
  const siteNames = new Set([...named].filter(([, cs]) => cs.some(has)).map(([n]) => n));
  // Names that reach a site: a name with a site, then any name with a body calling one, to a fixed point.
  const reaching = new Set(siteNames);
  for (let grew = true; grew;) {
    grew = false;
    for (const [n, cs] of named) {
      if (!reaching.has(n) && cs.some((c) => c.calls.some((k) => reaching.has(bare(k))))) {
        reaching.add(n);
        grew = true;
      }
    }
  }
  // The graph of tail calls between names, and each name's component in it.
  const tails = new Map<string, Set<string>>();
  for (const [n, cs] of named) {
    const to = new Set<string>();
    for (const c of cs) for (const t of c.targets[query] ?? []) if (t !== "" && named.has(bare(t))) to.add(bare(t));
    tails.set(n, to);
  }
  const comp = new Map<string, number>();
  const comps = components(tails);
  comps.forEach((c, k) => { for (const n of c) comp.set(n, k); });
  const callers = new Map<string, number>();
  const all = tally();
  const byLib = new Map<string, Tally & { name: string; sets: string[] }>();
  const bySet = new Map<string, Tally & { id: string; libraries: number }>();
  const libsOfSet = new Map<string, Set<string>>();
  const into = (lib: { name: string; sets: string[] }) => {
    if (!byLib.has(lib.name)) byLib.set(lib.name, { name: lib.name, sets: lib.sets, ...tally() });
    const out: Tally[] = [all, byLib.get(lib.name)!];
    for (const s of lib.sets) {
      if (!bySet.has(s)) bySet.set(s, { id: s, libraries: 0, ...tally() });
      if (!libsOfSet.has(s)) libsOfSet.set(s, new Set());
      libsOfSet.get(s)!.add(lib.name);
      out.push(bySet.get(s)!);
    }
    return out;
  };
  for (const s of scans) {
    for (const [file, , outcome] of s.stmts) {
      for (const t of into(libraryOf(s.root, file))) {
        t.statements += 1;
        if (outcome === "lowers") t.lowers += 1;
        if (outcome === "refused") t.refused += 1;
      }
    }
  }
  for (const { c, lib } of codes) {
    const n = c.sites[query]?.length ?? 0;
    const hits = c.calls.filter((k) => siteNames.has(bare(k)));
    for (const k of new Set(hits.map(bare))) callers.set(k, (callers.get(k) ?? 0) + 1);
    const targets = c.kind === "body" && c.name !== "" ? (c.targets[query] ?? []) : [];
    const self = targets.filter((t) => t !== "" && bare(t) === c.name).length;
    const cycle = targets.filter((t) => t !== "" && named.has(bare(t)) && comp.get(bare(t)) === comp.get(c.name)).length;
    const dynamicSites = (c.targets[query] ?? []).filter((t) => t === "").length;
    for (const t of into(lib)) {
      t.dynamic_sites += dynamicSites;
      t.self_sites += self;
      if (self > 0) t.self_bodies += 1;
      t.cycle_sites += cycle;
      if (cycle > 0) t.cycle_bodies += 1;
      t.codes += 1;
      if (c.kind === "body") t.bodies += 1;
      t.xstmts += c.stmts;
      t.sites += n;
      if (n > 0) t.site_codes += 1;
      if (n > 0 && c.kind === "body") t.site_bodies += 1;
      if (hits.length > 0) t.callers += 1;
      t.caller_calls += hits.length;
      if (c.calls.some((k) => reaching.has(bare(k)))) t.reach += 1;
      t.calls += c.calls.length + c.dynamic;
      t.dynamic += c.dynamic;
      t.resolved += c.calls.filter((k) => named.has(bare(k))).length;
    }
  }
  for (const [s, libs] of libsOfSet) bySet.get(s)!.libraries = libs.size;
  const top = [...siteNames]
    .map((name) => {
      const cs = named.get(name) ?? [];
      return { name, bodies: cs.length, sites: cs.reduce((a, c) => a + (c.sites[query]?.length ?? 0), 0), callers: callers.get(name) ?? 0 };
    })
    .sort((a, b) => b.callers - a.callers || byCodePoint(a.name, b.name))
    .slice(0, 40);
  return {
    query,
    measured,
    verne,
    coverage: all,
    sets: [...bySet.values()].sort((a, b) => byCodePoint(a.id, b.id)),
    libraries: [...byLib.values()].sort((a, b) => b.sites - a.sites || byCodePoint(a.name, b.name)),
    top,
    cycles: comps.filter((c) => c.length > 1).sort((x, y) => y.length - x.length || byCodePoint(x[0]!, y[0]!)).slice(0, 40),
    missed: [
      "statements that don't lower (statements - lowers - refused), and the code they would define; a refused statement's codes are scanned up to its refusal stub",
      "calls whose callee is known only at run time (dynamic): closures, arguments, values",
      "dispatch: a call reaches every corpus body of its name, in any module, so reach is an upper bound by name",
      "dynamic hits: the machine counts no steps per statement yet (#4097, b')",
    ],
  };
}

/** The report's libraries and sets as TSV, a header first. */
export function tsv(r: Report): string {
  const cols: (keyof Tally)[] = ["statements", "lowers", "refused", "codes", "bodies", "xstmts", "sites", "site_codes", "site_bodies", "callers", "caller_calls", "reach", "calls", "dynamic", "resolved", "dynamic_sites", "self_sites", "self_bodies", "cycle_sites", "cycle_bodies"];
  const rows = [["kind", "name", "sets", ...cols].join("\t")];
  rows.push(["all", "*", "*", ...cols.map((k) => String(r.coverage[k]))].join("\t"));
  for (const s of r.sets) rows.push(["set", s.id, s.id, ...cols.map((k) => String(s[k]))].join("\t"));
  for (const l of r.libraries) rows.push(["library", l.name, l.sets.join(","), ...cols.map((k) => String(l[k]))].join("\t"));
  return `${rows.join("\n")}\n`;
}

/** Each statement of the root's stmts.tsv through the driver, a file a batch, as `inventory.ts measure` sends them. */
export async function scanRoot(root: Root, driver: string): Promise<void> {
  const env = realEnv();
  const d = join(INVENTORY, root);
  const out = join(OUT, root);
  mkdirSync(out, { recursive: true });
  const word = MODULE[root] ? ` ${MODULE[root]}` : "";
  const rows = splitLines(readFileSync(join(d, "stmts.tsv"), "utf8")).map((x) => x.split("\t"));
  const byFile = new Map<string, string[][]>();
  for (const r of rows) byFile.set(r[0] ?? "", [...(byFile.get(r[0] ?? "") ?? []), r]);
  const codes = openSync(join(out, "codes.jsonl"), "w");
  const stmts = openSync(join(out, "stmts.tsv"), "w");
  try {
    for (const [f, rs] of [...byFile.entries()].sort((a, b) => byCodePoint(a[0], b[0]))) {
      const text = readFileSync(join(d, f));
      const todo = rs.filter((r) => !(r[6] ?? "").split(/\s+/).includes("head:module"));
      const lines = todo.map((r) => {
        const start = Number(r[4]);
        return `scan ${text.subarray(start, start + Number(r[5])).toString("hex")}${word}\n`;
      });
      let got = todo.length > 0 ? await env.runDriver(driver, lines.join(""), 300) : [];
      if (got === null || got.length !== todo.length) {
        got = [];
        for (const line of lines) {
          const g = await env.runDriver(driver, line, 60);
          got.push(g && g.length > 0 ? (g[0] ?? "") : "timeout");
        }
      }
      todo.forEach((r, k) => {
        const g = got[k] ?? "";
        const cs = g === "timeout" ? null : parseScan(g, f, r[2] ?? "");
        writeSync(stmts, `${f}\t${r[2] ?? ""}\t${outcomeOf(cs, g === "timeout", r[6] ?? "")}\n`);
        for (const c of cs ?? []) writeSync(codes, `${JSON.stringify(c)}\n`);
      });
      env.err(`${f} ${todo.length}\n`);
    }
  } finally {
    closeSync(codes);
    closeSync(stmts);
  }
}

/** A root's scan, as `scanRoot` wrote it. */
export function loadScan(root: Root, dir = OUT): Scanned | null {
  const d = join(dir, root);
  if (!existsSync(join(d, "stmts.tsv"))) return null;
  const stmts = splitLines(readFileSync(join(d, "stmts.tsv"), "utf8")).filter((l) => l !== "")
    .map((l) => l.split("\t") as [string, string, Outcome]);
  const codes = splitLines(readFileSync(join(d, "codes.jsonl"), "utf8")).filter((l) => l !== "").map((l) => JSON.parse(l) as Code);
  return { root, stmts, codes };
}

const today = () => new Date().toISOString().slice(0, 10);
const head = () => spawnSync("git", ["-C", ROOT, "rev-parse", "--short=10", "HEAD"], { encoding: "utf8" }).stdout.trim();

export async function main(argv: string[]): Promise<number> {
  const [cmd, ...rest] = argv;
  const opt = (name: string) => {
    const k = rest.indexOf(name);
    if (k < 0) return null;
    const v = rest[k + 1] ?? null;
    rest.splice(k, 2);
    return v;
  };
  if (cmd === undefined || cmd === "-h" || cmd === "--help") {
    writeOut(`${DOC}\n`);
    return cmd === undefined ? 2 : 0;
  }
  if (cmd === "run") {
    const driver = opt("--driver") ?? DRIVER;
    const roots = rest.length > 0 ? rest : [...ROOTS];
    for (const r of roots) {
      if (!(ROOTS as readonly string[]).includes(r)) {
        writeErr(`scan: no root ${r} (${ROOTS.join(", ")})\n`);
        return 2;
      }
      await scanRoot(r as Root, driver);
    }
    return 0;
  }
  if (cmd === "report") {
    const json = opt("--json");
    const t = opt("--tsv");
    const [query] = rest;
    if (query === undefined) {
      writeErr("scan: report QUERY\n");
      return 2;
    }
    const scans = ROOTS.map((r) => loadScan(r)).filter((s): s is Scanned => s !== null);
    const r = report(query, scans, today(), head());
    const text = `${JSON.stringify(r, null, 1)}\n`;
    if (json !== null) writeFileSync(json, text);
    else writeOut(text);
    if (t !== null) writeFileSync(t, tsv(r));
    return 0;
  }
  writeErr(`scan: no command ${cmd}\n${DOC}\n`);
  return 2;
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
