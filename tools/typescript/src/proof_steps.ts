/**
 * Where a crate's proof time goes (#2304): the steps that AnTT spent on each generated answer, read from
 * the records that the crate's last `NAME.dev` run left in its cache.
 *
 *     bun tools/typescript/src/proof_steps.ts syntax                  totals, by goal kind, by tactic call, top goals
 *     bun tools/typescript/src/proof_steps.ts syntax --functions      also the costliest functions
 *     bun tools/typescript/src/proof_steps.ts syntax --top 40         more goals (default 15)
 *     bun tools/typescript/src/proof_steps.ts syntax --tsv            one line per goal: name, E, K, then each call
 *     bun tools/typescript/src/proof_steps.ts --state DIR             another `.dev` state (`RATTLE_DEV_STATE`)
 *     bun tools/typescript/src/proof_steps.ts syntax --proofs         also the hand-written proofs' records,
 *                                                                     where the state has them (a fresh trial
 *                                                                     writes none for proofs/ today)
 *     bun tools/typescript/src/proof_steps.ts syntax --fresh          run its .dev into a new state first
 *
 * Across crates (#2385):
 *
 *     bun tools/typescript/src/proof_steps.ts --all                   every crate whose .dev state is in bazel-bin
 *     bun tools/typescript/src/proof_steps.ts --fresh lexer eval //tests/drivers/nat:nat_driver --into DIR
 *     bun tools/typescript/src/proof_steps.ts --all --root DIR        states laid out like bazel-bin (--into's)
 *
 * The report ranks crates by the steps their failed tactic calls wasted (and gives each one's rank by
 * steps), then the patterns (calls, in order, and goal kind) and the functions that waste most, and the
 * hottest records. `--tsv` gives one line per record, the crate first. Each state's age is shown: one
 * that edits reused repeats goals, and `--fresh` gives one run's figures.
 *
 * Run `bazel run //PACKAGE:NAME.dev` first, from a fresh state for a whole crate's figures: an unchanged
 * declaration keeps the record of the run that checked it, so after edits the figures mix runs.
 * (`RATTLE_DEV_STATE=DIR bazel run …` gives a fresh one.)
 *
 * Each record pack (`theorem.cache/records/*.decls.oantt`) holds, for each declaration, a JSON report:
 * `steps` (elaboration E, kernel K) and `calls`, each tactic call's name, steps and whether it proved
 * the goal. Steps don't depend on the machine or its load, unlike seconds. The default tactic calls
 * `grind_qf`, then `grind` with `default_tactic`; a failed `grind_qf` that costs about 4,000,000 steps
 * (its search budget) is the sign that it unfolded a definition it can't use, as `run` was in
 * syntax (strategies/choose-what-unfolds.md).
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crateDir } from "../lib/crate_dirs.ts";
import { ROOT } from "../lib/toolkit.ts";

export type Call = { tactic: string; steps: number; proved: boolean };
export type Report = { name: string; e: number; k: number; calls: Call[]; pack: string };

/** The end (one past the closing brace) of the JSON object that starts at `start`, or -1. */
export function objectEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

/** The declarations' reports in one record pack's bytes, read as UTF-8. */
export function reports(text: string, pack = ""): Report[] {
  const found: Report[] = [];
  for (let at = text.indexOf('{"aux":'); at >= 0; at = text.indexOf('{"aux":', at + 1)) {
    const end = objectEnd(text, at);
    if (end < 0) break;
    let it: { name?: unknown; steps?: unknown; calls?: unknown };
    try {
      it = JSON.parse(text.slice(at, end));
    } catch {
      continue;
    }
    if (typeof it.name !== "string" || !Array.isArray(it.steps)) continue;
    const calls = (Array.isArray(it.calls) ? it.calls : []).map((c: unknown[]) => ({
      tactic: String(c[0]),
      steps: Number(c[2]),
      proved: c[3] === true,
    }));
    found.push({ name: it.name, e: Number(it.steps[0]), k: Number(it.steps[1]), calls, pack });
  }
  return found;
}

const ANSWER_PACK = /-crate-answers(\.piece'\d+)?\.decls\.oantt$/;
/** The packs of what a crate's authors wrote: `proofs/` (each module its own pack) and the invariants. */
const HAND_PACK = /-crate-(proofs(\.[A-Za-z0-9_]+)*|invariants)(\.piece'\d+)?\.decls\.oantt$/;

/** Whether a report is of a generated answer or of a hand-written proof (`--proofs`). */
export const isAnswer = (r: Report) => ANSWER_PACK.test(r.pack);

/** The generated answers' reports in a `.dev` state (with `proofs`, also those of `proofs/` and the
 * invariants) (the packs of `Rattle-CRATE-crate-answers`), and how
 * many goals have more than one record: a state that edits have reused mixes runs. */
export function answers(state: string, proofs = false): { all: Report[]; repeated: number } {
  const dir = join(state, "theorem.cache", "records");
  if (!existsSync(dir)) throw new Error(`no records in ${dir}: run the crate's .dev first`);
  const all: Report[] = [];
  const wanted = proofs ? HAND_PACK : ANSWER_PACK;
  for (const pack of readdirSync(dir).sort()) {
    if (!ANSWER_PACK.test(pack) && !wanted.test(pack)) continue;
    all.push(...reports(readFileSync(join(dir, pack)).toString("utf8"), pack));
  }
  return { all, repeated: all.length - new Set(all.map((r) => r.name)).size };
}

/** The function a goal is about, from the crate's `mod-fn` names, longest first; else the first two parts. */
export function functionOf(goal: string, functions: string[]): string {
  for (const f of functions) if (goal.startsWith(f + "-")) return f;
  return goal.split("-").slice(0, 2).join("-");
}

/** A goal's kind: `returns`, `returns-clause-NAME`, `requires` (a call's), or what follows the function. */
export function kindOf(goal: string, fn: string): string {
  const rest = goal.slice(fn.length + 1);
  if (rest.startsWith("returns")) {
    const clause = rest.match(/-clause-([^-]+)/);
    return clause ? `returns-clause-${clause[1]}` : "returns";
  }
  if (/(^|-)requires(-|$)/.test(rest)) return "requires";
  const parts = rest.split("-");
  return parts.length > 1 ? `loop or step: ${parts[parts.length - 1]}` : rest;
}

/** The crate's functions as goals name them, `module-fn` (a root module's have no prefix), longest first. */
export function functionsOf(crate: string): string[] {
  return functionsIn(join(crateDir(crate), "src"));
}

/** The functions of the `.rt` files under `src`, as goals name them, longest first. */
export function functionsIn(src: string): string[] {
  if (!existsSync(src)) return [];
  const names = new Set<string>();
  for (const file of readdirSync(src, { recursive: true, encoding: "utf8" })) {
    if (!file.endsWith(".rt")) continue;
    const module = file.replace(/\.rt$/, "").replace(/\/mod$/, "").replaceAll("/", "-");
    const prefix = module === "lib" || module === "main" ? "" : module + "-";
    for (const m of readFileSync(join(src, file), "utf8").matchAll(/\bfn\s+([A-Za-z_][A-Za-z0-9_]*)/g)) names.add(prefix + m[1]);
  }
  return [...names].sort((a, b) => b.length - a.length);
}

const M = (n: number) => `${(n / 1e6).toFixed(1)} M`;

function table(rows: [string, number, number][], head: string): string[] {
  const out = [`| ${head} | Goals | Steps |`, "|---|---|---|"];
  for (const [key, count, steps] of rows) out.push(`| ${key} | ${count} | ${M(steps)} |`);
  return out;
}

function grouped(all: Report[], key: (r: Report) => string): [string, number, number][] {
  const by = new Map<string, [number, number]>();
  for (const r of all) {
    const k = key(r);
    const [c, s] = by.get(k) ?? [0, 0];
    by.set(k, [c + 1, s + r.e + r.k]);
  }
  return [...by].map(([k, [c, s]]) => [k, c, s] as [string, number, number]).sort((a, b) => b[2] - a[2]);
}

/** The report, as Markdown, ready for an issue. */
export function summary(all: Report[], functions: string[], top: number, byFunction: boolean): string[] {
  const total = all.reduce((n, r) => n + r.e + r.k, 0);
  const out = [`${all.length} answers, ${M(total)} steps (E ${M(all.reduce((n, r) => n + r.e, 0))}, K ${M(all.reduce((n, r) => n + r.k, 0))})`, ""];
  out.push(...table(grouped(all, (r) => kindOf(r.name, functionOf(r.name, functions))).slice(0, 12), "Goal kind"), "");
  const calls = new Map<string, [number, number]>();
  for (const r of all)
    for (const c of r.calls) {
      const k = `\`${c.tactic}\`, ${c.proved ? "proved" : "failed"}`;
      const [n, s] = calls.get(k) ?? [0, 0];
      calls.set(k, [n + 1, s + c.steps]);
    }
  out.push("| Tactic call | Calls | Steps |", "|---|---|---|");
  for (const [k, [n, s]] of [...calls].sort((a, b) => b[1][1] - a[1][1])) out.push(`| ${k} | ${n} | ${M(s)} |`);
  out.push("");
  if (byFunction) out.push(...table(grouped(all, (r) => functionOf(r.name, functions)).slice(0, top), "Function"), "");
  out.push("| Goal | Steps | Calls |", "|---|---|---|");
  for (const r of [...all].sort((a, b) => b.e + b.k - (a.e + a.k)).slice(0, top)) {
    const calls = r.calls.map((c) => `${c.tactic} ${c.proved ? "✓" : "✗"} ${M(c.steps)}`).join(", ");
    out.push(`| \`${r.name}\` | ${M(r.e + r.k)} | ${calls} |`);
  }
  return out;
}


// ---- Across crates (#2385): every `.dev` state at once, ranked by steps and by the steps tactics wasted.

/** A failed call that spent about this much ran out of its search budget (4,000,000 by default). */
export const BUDGET_OUT = 3_500_000;

/** The steps a report's failed tactic calls spent: its waste, since the goal was proved by a later call. */
export const wasted = (r: Report) => r.calls.reduce((n, c) => n + (c.proved ? 0 : c.steps), 0);

/** A report's calls as a pattern, `grind_qf ✗, grind ✓`: the failed calls, then those that proved. The
 * default tactic is `first_of (grind_qf, grind default_tactic)`, but a record doesn't always list its calls
 * in the order they ran, so the pattern sorts them. */
export const pattern = (r: Report) =>
  [...r.calls.filter((c) => !c.proved), ...r.calls.filter((c) => c.proved)].map((c) => `${c.tactic} ${c.proved ? "✓" : "✗"}`).join(", ") ||
  "(no call)";

/** One crate's records: its name, package, state, reports and the age of its newest pack in hours. */
export type Crate = { crate: string; pkg: string; state: string; all: Report[]; repeated: number; ageHours: number };

/** The `.dev` states under `root` (a `bazel-bin`, or a tree laid out like one): `PKG/NAME.dev.state`, under
 * `crates/` and `tests/`. Test packages' `NAME.tests.dev.state` only with `tests`. */
export function findStates(root: string, tests = false): { crate: string; pkg: string; state: string }[] {
  const found: { crate: string; pkg: string; state: string }[] = [];
  const visit = (rel: string, depth: number) => {
    let entries: string[];
    try {
      entries = readdirSync(join(root, rel)).sort();
    } catch {
      return;
    }
    for (const e of entries) {
      const m = e.match(/^(.+?)(\.tests)?\.dev\.state$/);
      if (m) {
        if (!m[2] || tests) found.push({ crate: m[1] + (m[2] ?? ""), pkg: rel, state: join(root, rel, e) });
        continue;
      }
      if (depth >= 6 || /\.(runfiles|cache|state|records|theorem|contracts|typing|below|layouts)$/.test(e)) continue;
      if (statSync(join(root, rel, e), { throwIfNoEntry: false })?.isDirectory()) visit(join(rel, e), depth + 1);
    }
  };
  for (const top of ["crates", "tests"]) visit(top, 0);
  return found;
}

/** Read each state's records; states with none are left out. */
export function readCrates(states: { crate: string; pkg: string; state: string }[], proofs = false, now = Date.now()): Crate[] {
  const out: Crate[] = [];
  for (const s of states) {
    let found: { all: Report[]; repeated: number };
    try {
      found = answers(s.state, proofs);
    } catch {
      continue;
    }
    if (found.all.length === 0) continue;
    const dir = join(s.state, "theorem.cache", "records");
    const newest = Math.max(...readdirSync(dir).map((f) => statSync(join(dir, f)).mtimeMs));
    out.push({ ...s, ...found, ageHours: Math.max(0, now - newest) / 3.6e6 });
  }
  return out;
}

const pct = (a: number, b: number) => (b > 0 ? `${Math.round((100 * a) / b)}%` : "–");
const sum = (rs: Report[], f: (r: Report) => number) => rs.reduce((n, r) => n + f(r), 0);
const steps = (r: Report) => r.e + r.k;

/** The report across crates, as Markdown: crates ranked by waste (with their rank by steps), the hottest
 * answers, and the patterns and functions that waste most. */
export function crossSummary(crates: Crate[], top: number, functionsOfPkg: (pkg: string) => string[]): string[] {
  const rows = crates.map((c) => ({
    c,
    total: sum(c.all, steps),
    waste: sum(c.all, wasted),
    outs: c.all.reduce((n, r) => n + r.calls.filter((k) => !k.proved && k.steps >= BUDGET_OUT).length, 0),
  }));
  const byTotal = [...rows].sort((a, b) => b.total - a.total).map((r) => r.c.crate);
  const total = rows.reduce((n, r) => n + r.total, 0);
  const waste = rows.reduce((n, r) => n + r.waste, 0);
  const out = [
    `${crates.length} crates, ${crates.reduce((n, c) => n + c.all.length, 0)} records, ${M(total)} steps, ` +
      `${M(waste)} of them (${pct(waste, total)}) in failed tactic calls`,
    "",
    "| Crate | Records | Steps (rank) | Wasted | Wasted share | Budget-outs | State age |",
    "|---|---|---|---|---|---|---|",
  ];
  for (const r of [...rows].sort((a, b) => b.waste - a.waste)) {
    const mixed = r.c.repeated > 0 ? `, ${r.c.repeated} repeated` : "";
    out.push(`| ${r.c.crate} | ${r.c.all.length} | ${M(r.total)} (${byTotal.indexOf(r.c.crate) + 1}) | ${M(r.waste)} | ` +
      `${pct(r.waste, r.total)} | ${r.outs} | ${r.c.ageHours.toFixed(0)} h${mixed} |`);
  }
  out.push("", "Budget-outs: failed calls of at least 3.5 M steps, the search budget spent. A state that edits reused " +
    "repeats goals; rerun `.dev` with a fresh `RATTLE_DEV_STATE` (`--fresh`) for one run's figures.", "");

  const known = new Map<string, string[]>();
  const flat = crates.flatMap((c) => {
    if (!known.has(c.pkg)) known.set(c.pkg, functionsOfPkg(c.pkg));
    return c.all.map((r) => {
      const fn = functionOf(r.name, known.get(c.pkg) ?? []);
      return { crate: c.crate, r, fn, kind: isAnswer(r) ? kindOf(r.name, fn) : "hand proof" };
    });
  });
  const ranked = <T>(key: (x: (typeof flat)[number]) => string, head: string, row: (k: string, n: number, s: number, w: number, by: string) => string) => {
    const groups = new Map<string, { n: number; s: number; w: number; by: Map<string, number> }>();
    for (const x of flat) {
      const k = key(x);
      const g = groups.get(k) ?? { n: 0, s: 0, w: 0, by: new Map() };
      g.n++;
      g.s += steps(x.r);
      g.w += wasted(x.r);
      g.by.set(x.crate, (g.by.get(x.crate) ?? 0) + wasted(x.r));
      groups.set(k, g);
    }
    out.push(head);
    for (const [k, g] of [...groups].filter(([, g]) => g.w > 0).sort((a, b) => b[1].w - a[1].w).slice(0, top)) {
      const by = [...g.by].filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, w]) => `${c} ${M(w)}`).join(", ");
      out.push(row(k, g.n, g.s, g.w, by));
    }
  };
  ranked((x) => `${pattern(x.r)} | ${x.kind}`,
    "Patterns (calls and goal kind), by steps wasted:\n\n| Calls | Goal kind | Records | Steps | Wasted | Crates, most wasted first |\n|---|---|---|---|---|---|",
    (k, n, st, w, by) => `| ${k} | ${n} | ${M(st)} | ${M(w)} | ${by} |`);
  ranked((x) => `${x.crate} | ${x.fn}`,
    "\nFunctions, by steps wasted:\n\n| Crate | Function | Records | Steps | Wasted |\n|---|---|---|---|---|",
    (k, n, st, w) => `| ${k} | ${n} | ${M(st)} | ${M(w)} |`);

  out.push("", "Hottest records:", "", "| Crate | Goal | Steps | Wasted | Calls |", "|---|---|---|---|---|");
  for (const { crate, r } of [...flat].sort((a, b) => steps(b.r) - steps(a.r)).slice(0, top)) {
    const calls = r.calls.map((c) => `${c.tactic} ${c.proved ? "✓" : "✗"} ${M(c.steps)}`).join(", ");
    out.push(`| ${crate} | \`${r.name}\` | ${M(steps(r))} | ${M(wasted(r))} | ${calls} |`);
  }
  return out;
}

/** A crate name or a label (`//tests/drivers/nat:nat_driver`) as its package and target. */
export function target(arg: string): { pkg: string; crate: string } {
  const m = arg.match(/^\/\/([^:]+):(.+)$/);
  if (m) return { pkg: m[1] ?? "", crate: m[2] ?? "" };
  return { pkg: crateDir(arg).slice(ROOT.length + 1), crate: arg };
}

/** Run `//PKG:CRATE.dev` into a fresh state, for one run's figures; the state's directory, or null. */
function fresh(pkg: string, crate: string, into: string): string | null {
  const state = join(into, pkg, `${crate}.dev.state`);
  rmSync(state, { recursive: true, force: true });
  mkdirSync(join(into, pkg), { recursive: true });
  const t0 = Date.now();
  const run = spawnSync("bazel", ["run", `//${pkg}:${crate}.dev`], {
    cwd: ROOT,
    env: { ...process.env, RATTLE_DEV_STATE: state },
    stdio: ["ignore", "ignore", "inherit"],
  });
  console.error(`${crate}: .dev in ${((Date.now() - t0) / 1000).toFixed(0)} s, exit ${run.status}`);
  return existsSync(join(state, "theorem.cache", "records")) ? state : null;
}

const USAGE = `usage: proof_steps.ts CRATE [--functions] [--top N] [--tsv] [--proofs] [--state DIR | --fresh]
       proof_steps.ts --all [--root DIR] [--tests] [--top N] [--tsv] [--proofs]
       proof_steps.ts --fresh CRATE|//PKG:NAME ... [--into DIR] [--top N]`;

function main(argv: string[]): number {
  let state = "";
  const named: string[] = [];
  let top = 15;
  let tsv = false;
  let byFunction = false;
  let all = false;
  let root = join(ROOT, "bazel-bin");
  let tests = false;
  let proofs = false;
  let runFresh = false;
  let into = "";
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? "";
    if (a === "--state") state = argv[++i] ?? "";
    else if (a === "--top") top = Number(argv[++i]);
    else if (a === "--tsv") tsv = true;
    else if (a === "--functions") byFunction = true;
    else if (a === "--all") all = true;
    else if (a === "--root") root = argv[++i] ?? "";
    else if (a === "--tests") tests = true;
    else if (a === "--proofs") proofs = true;
    else if (a === "--fresh") runFresh = true;
    else if (a === "--into") into = argv[++i] ?? "";
    else if (a === "-h" || a === "--help") {
      console.log(USAGE);
      return 0;
    } else if (a.startsWith("-")) {
      console.error(`unknown option ${a}\n${USAGE}`);
      return 2;
    } else named.push(a);
  }
  if (!all && named.length === 0 && !state) {
    console.error(USAGE);
    return 2;
  }
  const srcOf = (pkg: string) => functionsIn(join(ROOT, pkg, "src"));

  // Fresh runs first: each named crate's `.dev` into a new state.
  let freshStates: { crate: string; pkg: string; state: string }[] | null = null;
  if (runFresh) {
    const dir = into || mkdtempSync(join(tmpdir(), "proof_steps-"));
    freshStates = [];
    for (const n of named) {
      const t = target(n);
      const s = fresh(t.pkg, t.crate, dir);
      if (s) freshStates.push({ ...t, state: s });
    }
    console.error(`states in ${dir} (--all --root ${dir} reads them again)`);
    if (named.length === 1) {
      if (freshStates.length === 0) return 1;
      state = freshStates[0]?.state ?? "";
    }
  }

  // Several crates, or every state: the cross-crate report.
  if (all || named.length > 1) {
    let crates: Crate[];
    if (freshStates) crates = readCrates(freshStates, proofs);
    else if (named.length > 0)
      crates = readCrates(named.map((n) => {
        const t = target(n);
        return { ...t, state: join(root, t.pkg, `${t.crate}.dev.state`) };
      }), proofs);
    else crates = readCrates(findStates(root, tests), proofs);
    if (crates.length === 0) {
      console.error(`error: no .dev records under ${root}: run a crate's .dev first`);
      return 1;
    }
    if (tsv) {
      for (const c of crates)
        for (const r of c.all)
          console.log([c.crate, r.name, r.e, r.k, wasted(r), ...r.calls.map((k) => `${k.tactic}:${k.proved ? 1 : 0}:${k.steps}`)].join("\t"));
      return 0;
    }
    console.log(crossSummary(crates, top, srcOf).join("\n"));
    return 0;
  }

  const crate = named[0] ?? "";
  let where: { pkg: string; crate: string } | null = null;
  try {
    where = crate ? target(crate) : null;
  } catch (e) {
    if (!state) {
      console.error(`error: ${(e as Error).message}`);
      return 1;
    }
  }
  if (!state && where) state = join(root, where.pkg, `${where.crate}.dev.state`);
  let found: { all: Report[]; repeated: number };
  try {
    found = answers(state, proofs);
    if (found.repeated > 0)
      console.error(`warning: ${found.repeated} goals have more than one record, from runs before an edit; ` +
        "for one run's figures, use --fresh (or rerun .dev with a fresh RATTLE_DEV_STATE and pass it as --state)");
  } catch (e) {
    console.error(`error: ${(e as Error).message}`);
    return 1;
  }
  if (tsv) {
    for (const r of found.all) console.log([r.name, r.e, r.k, ...r.calls.map((c) => `${c.tactic}:${c.proved ? 1 : 0}:${c.steps}`)].join("\t"));
    return 0;
  }
  console.log(summary(found.all, where ? srcOf(where.pkg) : [], top, byFunction).join("\n"));
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
