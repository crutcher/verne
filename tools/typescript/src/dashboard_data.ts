#!/usr/bin/env bun
/**
 * Writes the progress dashboard's data files from GitHub and the local toolchain state (#2118, ported
 * from `tools/python/dashboard_data.py`, #829; the same files byte for byte):
 *
 *     bun tools/typescript/src/dashboard_data.ts OUT_DIR
 *
 * `issues.json` (every issue: its status, kind, schedule rank and iteration, and its work area),
 * `iterations.json` (the schedule's iterations that hold open issues, and those to come), `milestones.json`
 * and `areas.json` (each milestone's tasks by status, and by work area), `graph.json` (the open work, with
 * progress and the open issues each waits on, and its depth among them), and `facts.json` (the Rattle
 * toolchain's state and the pull request counts). The schedule is read through `lib/schedule.ts`.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { writeOut } from "../lib/output.ts";
import { pyDumps, pyFixed, pyRound } from "../lib/pyrepr.ts";
import { ghCli, type Gh, project as readProject, type Row, scheduled as readScheduled } from "../lib/schedule.ts";

export const REPO = "crutcher/verne";

/** What the tool reads from outside: GitHub (`gh` with arguments, its JSON answer, and the schedule's
 * GraphQL), the clock, and the Rattle checkout's bootstrap. Tests replace it. */
export interface Env {
  gh: (...args: string[]) => any;
  schedule: Gh;
  /** Now, in milliseconds. */
  now: () => number;
  /** Today's local date, `YYYY-MM-DD`. */
  today: () => string;
  /** The local time zone's abbreviation (Python's `%Z`). */
  zone: (ms: number) => string;
  rattle: string;
  /** The pids of a running `bootstrap.sh`, and a pid's elapsed seconds. */
  bootstrapPids: () => string[];
  elapsed: (pid: string) => number;
}

const pad = (n: number) => String(n).padStart(2, "0");
const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hhmm = (ms: number) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export const realEnv: Env = {
  gh: (...args) => {
    const done = spawnSync("gh", args, { encoding: "utf8", maxBuffer: 1 << 30 });
    if (done.status !== 0) throw new Error(`gh ${args.join(" ")}: ${done.stderr}`);
    return JSON.parse(done.stdout);
  },
  schedule: ghCli,
  now: () => Date.now(),
  today: () => localDate(new Date()),
  zone: (ms) => new Intl.DateTimeFormat("en-US", { timeZoneName: "short" }).formatToParts(new Date(ms)).find(p => p.type === "timeZoneName")?.value ?? "",
  rattle: join(homedir(), "git/rattle"),
  bootstrapPids: () => spawnSync("pgrep", ["-f", "bootstrap.sh"], { encoding: "utf8" }).stdout.split(/\s+/).filter(Boolean),
  elapsed: (pid) => Number(spawnSync("ps", ["-o", "etimes=", "-p", pid], { encoding: "utf8" }).stdout.trim() || 0),
};

export function status(issue: { state: string }, labels: string[]): string {
  if (issue.state === "CLOSED") return "Done";
  for (const [name, word] of [["status:blocked", "Blocked"], ["status:in-progress", "In progress"],
    ["status:ready-for-review", "In review"], ["decision", "Needs your decision"]] as const) if (labels.includes(name)) return word;
  return "Planned";
}

/** Each card's color says what kind of work it is. The first rule that fits decides. */
export function category(row: { milestone: string; title: string }, labels: string[]): string {
  const code = row.milestone !== "None" ? (row.milestone.trim().split(/\s+/)[0] ?? "") : "";
  const title = row.title;
  if (labels.includes("bug") || labels.includes("upstream-julia")) return "Bugs";
  if (code === "T1" || code === "T3" || code === "M3" || labels.includes("area:testing") || labels.includes("conformance")) return "Testing";
  if (code === "T2" || code === "T4") return "Tooling";
  if (code === "T5" || code === "M0" || labels.includes("infra") || title.includes("Horizon")) return "Infrastructure";
  if (/\b(Nat|BigInt|BigFloat|[Bb]ig numbers|numeric literals)\b/.test(title)) return "Numbers";
  if (labels.includes("area:syntax") || code === "M1" || code === "M2" || title.includes("validate_tokens")) return "Syntax";
  return "Semantics";
}

export function order(title: string): number {
  const m = /^([MST])(\d+)/.exec(title);
  if (!m) throw new Error(`dashboard_data: a milestone title that isn't M/S/T and a number: ${title}`);
  return "MTS".indexOf(m[1]!) * 100 + Number(m[2]);
}

const STATUS_KEYS = [["Done", "done"], ["In progress", "in_progress"], ["In review", "in_review"],
  ["Blocked", "blocked"], ["Needs your decision", "decision"], ["Planned", "not_started"]] as const;

function byStatus(tasks: { status: string }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [word, key] of STATUS_KEYS) out[key] = tasks.filter(r => r.status === word).length;
  return out;
}

/** A card's name: a few words. Rules give most; these read better said by hand. */
const SHORT: Record<number, string> = {
  5: "Conformance harness", 21: "Parser losslessness", 22: "Parser conformance", 42: "Grapheme clusters",
  27: "Heap and arrays", 30: "Modules and the CLI", 43: "Bidi formatting", 44: "Julia test library", 45: "Upstream: overlong UTF-8", 47: "Upstream: ' after string",
  49: "Matcher trait", 50: "Matcher combinators", 51: "Container matchers", 52: "Option/Result matchers",
  53: "Lexer tests → matchers", 54: "Parser tests → matchers", 69: "Integer literal values", 70: "String escapes",
  73: "Identifier normalization", 92: "validate_tokens", 95: "Literal values", 96: "BigInt", 97: "BigFloat",
  99: "Big numbers", 100: "Differential fuzzing", 101: "Horizon", 105: "Property testing", 108: "Depth exhaustion",
  109: "Leaves vs tokens", 110: "Float literal bugs", 117: "Mutation testing", 118: "Shared limb lemmas",
  119: "Fuzz lexer & parser", 120: "Julia test files", 121: "Benchmarks", 122: "Faster Nat", 123: "Tracker graph",
};

/** Python's `str.split()`: on runs of whitespace, no empty parts. */
const words = (s: string) => s.split(/\s+/).filter(Boolean);

export function shortName(number: number, title: string): string {
  if (number in SHORT) return SHORT[number]!;
  const m = /^[MT]\d+: (.*)/.exec(title);
  if (m) title = m[1]!;  // an epic: its milestone's name
  const first = title.split(":")[0]!;
  let head = title.includes(":") && words(first).length <= 3 ? first : title;
  head = head.replace(/\s*\(.*?\)/g, "").split(",")[0]!;
  const w = words(head);
  return w.slice(0, 4).join(" ") + (w.length > 4 ? "…" : "");
}

/** The first paragraph of an issue's text, as plain words. */
export function summary(body: string | null | undefined): string {
  for (let para of (body || "").split(/\n\s*\n/)) {
    para = para.trim();
    if (!para || ["#", "- [", "* [", "|", "```", "<!--"].some(p => para.startsWith(p))) continue;
    // Lines that only point elsewhere ("Part of #37. Depends on #49.") say nothing on their own.
    const bare = para.replace(/#\d+|[^A-Za-z ]/g, " ");
    if ([...para].length < 90 && /^(Part of|Split (from|out of)|Related|related|Restated in|See the claims|Depends on|Stage [AB])/.test(para)) continue;
    if (words(bare).length < 4) continue;
    let text = para.replace(/<[^>]+>/g, " ");
    text = text.replace(/^\s*[-*] /gm, "");
    text = text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
    text = text.replaceAll("`", "").replaceAll("**", "");
    text = words(text).join(" ");
    const cps = [...text];
    if (cps.length <= 420) return text;
    const cut = cps.slice(0, 419).join("");
    const at = cut.lastIndexOf(" ");
    return (at < 0 ? cut : cut.slice(0, at)) + "…";
  }
  return "";
}

/** The bootstrap's state, with a range of hours left: dashboard_data.py's `bootstrap`, whose guesses
 * (Rattle's figures: four to six hours on 12 cores, stage 1 about two) it keeps. */
export function bootstrap(env: Env): Record<string, string | number> {
  const root = `${env.rattle}/rattle/build`;
  const logPath = `${env.rattle}/bootstrap.log`;
  const log = existsSync(logPath) ? new TextDecoder("utf-8").decode(readFileSync(logPath)) : "";
  const stages = [...log.matchAll(/^Stage (\d)/gm)].map(m => Number(m[1]));
  const stage = stages.length ? stages[stages.length - 1]! : 0;
  const now = env.now() / 1000;
  if (existsSync(`${root}/rattle`)) return { state: "Built", stage: 5, remaining: "none", eta: "", elapsed: "", basis: "The compiler is built." };
  const pids = env.bootstrapPids();
  if (!pids.length) {
    return { state: "Stopped", stage, remaining: "unknown", eta: "", elapsed: "",
      basis: "The bootstrap isn't running and the compiler isn't built, so it has to be started again." };
  }
  const age = Math.max(...pids.map(env.elapsed));
  const later: Record<number, [number, number]> = { 2: [0.9, 1.8], 3: [0.4, 0.8], 4: [0.35, 0.7], 5: [0.35, 0.7] };
  const sum = (from: number, i: 0 | 1) => { let s = 0; for (let m = from; m < 6; m++) s += later[m]![i]; return s; };
  let low: number, high: number, state: string, basis: string;
  if (stage <= 1) {
    let phase: string, here: [number, number];
    if (log.includes("survey:")) [phase, here] = ["running its backend", [0.15, 1.0]];
    else if (/^MIR: \d+ batches/m.test(log)) [phase, here] = ["finishing its front end", [0.3, 1.25]];
    else if (log.includes("names:")) [phase, here] = ["resolving names", [0.75, 1.75]];
    else if (log.includes("Stage 1")) [phase, here] = ["parsing", [1.0, 2.0]];
    else [phase, here] = ["building AnTT", [1.25, 2.25]];
    low = here[0] + sum(2, 0);
    high = here[1] + sum(2, 1);
    state = `Stage 1 of 5, ${phase}`;
    basis = `Stage 1 is ${phase}, guessed at ${pyFixed(here[0] * 60)} to ${pyFixed(here[1] * 60)} more minutes. `
      + "Stages 2 to 5 follow, which Rattle's figures put at two to four hours together.";
  } else {
    const dir = `${root}/stage${stage}`;
    const times = existsSync(dir) ? readdirSync(dir).filter(f => !f.startsWith(".")).map(f => statSync(join(dir, f)).mtimeMs / 1000) : [];
    const started = times.length ? Math.min(...times) : now;
    const ran = (now - started) / 3600;
    low = Math.max(later[stage]![0] - ran, 0.05) + sum(stage + 1, 0);
    high = Math.max(later[stage]![1] - ran, 0.25) + sum(stage + 1, 1);
    state = `Stage ${stage} of 5`;
    basis = `Stage ${stage} began ${pyFixed(ran * 60)} minutes ago, and doesn't report its progress. This splits Rattle's `
      + "figure of two to four hours for stages 2 to 5 by a guess at each one's part.";
  }
  const fmt = (h: number) => (h < 1 ? `${pyFixed(h * 60)} minutes` : `${pyFixed(h, 1)} hours`);
  const clock = (h: number) => hhmm((now + h * 3600) * 1000);
  return { state, stage, remaining: `${fmt(low)} to ${fmt(high)}`, eta: `${clock(low)} to ${clock(high)} ${env.zone(env.now())}`,
    elapsed: fmt(age / 3600), basis };
}

const addDays = (iso: string, days: number) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };

/** Every file's data, by name, and the line printed at the end. */
export function build(env: Env): { files: Record<string, unknown>; boot: Record<string, string | number>; line: string } {
  const issues: any[] = env.gh("issue", "list", "-R", REPO, "--state", "all", "--limit", "5000", "--json",
    "number,title,state,labels,milestone,url,closedAt,body,issueType");
  const prs: any[] = env.gh("pr", "list", "-R", REPO, "--state", "all", "--limit", "5000", "--json", "number,title,state,url,mergedAt");
  const milestones: any[] = env.gh("api", `repos/${REPO}/milestones?state=all&per_page=100`);
  // `gh … list` stops at its --limit without saying so: a full list must stay below it.
  for (const [name, got] of [["issues", issues], ["pull requests", prs]] as const) {
    if (got.length >= 5000) throw new Error(`dashboard_data.ts: ${got.length} ${name}, at the --limit; raise it`);
  }
  if (milestones.length >= 100) throw new Error("dashboard_data.ts: 100 milestones, a full page; page through them");

  // The schedule order: each open issue's Rank and Iteration in the project, or null if it isn't in it.
  const proj = readProject(env.schedule);
  const sched = new Map<number, Row>(readScheduled(env.schedule, proj, undefined, env.now()).map(r => [r.number, r]));

  // The iterations, in order: the current one and those to come, after any that are over but still hold an open issue.
  const held = new Set([...sched.values()].map(r => r.iteration));
  const today = env.today();
  const iterations: Record<string, unknown>[] = [];
  for (const it of [...proj.iterations.completed.filter(i => held.has(i.title)), ...proj.iterations.active]) {
    const end = addDays(it.start, it.duration - 1);
    iterations.push({ order: iterations.length, title: it.title, start: it.start, end, duration: it.duration,
      current: it.start <= today && today <= end, open: [...sched.values()].filter(r => r.iteration === it.title).length });
  }

  const rows: any[] = [];
  for (const issue of [...issues].sort((a, b) => a.number - b.number)) {
    const labels: string[] = issue.labels.map((l: any) => l.name);
    const r = sched.get(issue.number);
    const row: any = {
      number: issue.number, title: issue.title, milestone: issue.milestone?.title ?? "None",
      status: status(issue, labels), kind: labels.includes("epic") ? "Epic" : "Task",
      decision: labels.includes("decision"), url: issue.url, rank: r?.rank ?? null,
      iteration: r?.iteration ?? null, iteration_start: r?.iteration_start ?? null,
    };
    row.category = category(row, labels);
    rows.push(row);
  }

  const ms: any[] = [];
  const areas: any[] = [];
  for (const m of [...milestones].sort((a, b) => order(a.title) - order(b.title))) {
    const tasks = rows.filter(r => r.milestone === m.title && r.kind === "Task");
    const done = tasks.filter(r => r.status === "Done").length;
    const active = tasks.filter(r => ["In progress", "In review", "Blocked"].includes(r.status)).length;
    const code: string = m.title.trim().split(/\s+/)[0];
    const space = m.title.indexOf(" ");
    if (space < 0) throw new Error(`dashboard_data: a milestone title with no name: ${m.title}`);
    ms.push({
      order: order(m.title), milestone: m.title, code, name: m.title.slice(space + 1), about: m.description ?? null,
      tasks: tasks.length, done, active, planned: tasks.length - done - active,
      split: tasks.length > 0, track: m.title.startsWith("T") ? "Tooling" : "Feature",
      phase: tasks.length && done === tasks.length ? "Done" : done || active ? "Active" : "Ahead",
      ...byStatus(tasks),
    });
    // The milestone's tasks by work area (each issue's category), largest first.
    const count = (a: string) => tasks.filter(r => r.category === a).length;
    const names = [...new Set<string>(tasks.map(r => r.category))].sort((a, b) => count(b) - count(a) || (a < b ? -1 : a > b ? 1 : 0));
    for (const area of names) {
      const mine = tasks.filter(r => r.category === area);
      areas.push({ key: `${code}/${area}`, milestone: m.title, code, area, tasks: mine.length, ...byStatus(mine) });
    }
  }

  // The graph of open work: each open issue with its progress, and the open issues it waits on. A log
  // (issue type Log, such as the state issue #39) isn't work, so it is left out.
  const byNumber = new Map(rows.map(r => [r.number, r]));
  const share = new Map(ms.map(m => [m.milestone, [m.done, m.tasks] as [number, number]]));
  const graph: any[] = [];
  for (const issue of [...issues].sort((a, b) => a.number - b.number)) {
    if (issue.state !== "OPEN" || issue.issueType?.name === "Log" || issue.number === 39) continue;
    const row = byNumber.get(issue.number);
    const body: string = issue.body || "";
    const boxes = [...body.matchAll(/^\s*[-*] \[([ xX])\]/gm)].map(b => b[1]);
    let done: number, total: number;
    if (boxes.length) [done, total] = [boxes.filter(b => b !== " ").length, boxes.length];
    else if (row.kind === "Epic") [done, total] = share.get(row.milestone) ?? [0, 0];
    else [done, total] = [0, 0];
    const blockers: any[] = env.gh("api", `repos/${REPO}/issues/${issue.number}/dependencies/blocked_by`);
    const waits = blockers.filter(b => b.state === "open" && byNumber.has(b.number)).map(b => b.number as number).sort((a, b) => a - b);
    const code = row.milestone !== "None" ? row.milestone.trim().split(/\s+/)[0] : "";
    const about = row.kind === "Epic" && code ? (ms.find(m => m.milestone === row.milestone)?.about ?? "") : "";
    graph.push({
      number: row.number, short: shortName(row.number, row.title), title: row.title,
      summary: about || summary(body), category: row.category, url: row.url, milestone: row.milestone, code,
      track: code.startsWith("T") ? "Tooling" : "Feature", kind: row.kind, status: row.status,
      done, total, percent: total ? pyRound((100 * done) / total) : 0,
      waits_on: waits.join(" "), rank: row.rank, iteration: row.iteration, iteration_start: row.iteration_start,
    });
  }
  const open = new Set(graph.map(g => g.number));
  for (const g of graph) g.waits_on = g.waits_on.split(" ").filter((n: string) => n && open.has(Number(n))).join(" ");

  // An issue's depth is the longest chain of open "blocked by" links before it: 0 for what can start
  // now, and one more than its deepest blocker otherwise. A link that closes a loop counts for nothing.
  const byOpen = new Map(graph.map(g => [g.number, g]));
  const depths = new Map<number, number>();
  const depth = (n: number, visiting: Set<number> = new Set()): number => {
    if (depths.has(n)) return depths.get(n)!;
    if (visiting.has(n)) return -1;
    const waits = byOpen.get(n).waits_on.split(" ").filter(Boolean).map(Number);
    const inner = new Set(visiting).add(n);
    const d = waits.length ? Math.max(...waits.map((w: number) => depth(w, inner) + 1)) : 0;
    depths.set(n, d);
    return d;
  };
  for (const g of graph) g.depth = depth(g.number);

  const boot = bootstrap(env);
  const toolchain = String(boot.state);
  const facts = [
    { key: "toolchain", label: "Rattle compiler", value: toolchain,
      detail: "Bootstrapped from source at the pinned commit. Nothing in Rattle can be built or proved until it is done." },
    { key: "boot_remaining", label: "Time left", value: boot.remaining, detail: boot.basis },
    { key: "boot_eta", label: "Expected done", value: boot.eta, detail: "" },
    { key: "boot_elapsed", label: "Running for", value: boot.elapsed ?? "", detail: "" },
    { key: "boot_basis", label: "How this is estimated", value: boot.basis, detail: "" },
    { key: "refreshed", label: "Refreshed", value: `${hhmm(env.now())} ${env.zone(env.now())}`, detail: "" },
    { key: "merged", label: "Pull requests merged", value: String(prs.filter(p => p.state === "MERGED").length), detail: "Into main." },
    { key: "open_prs", label: "Pull requests open", value: String(prs.filter(p => p.state === "OPEN").length), detail: "" },
  ];
  return {
    files: { "iterations.json": iterations, "issues.json": rows, "milestones.json": ms, "areas.json": areas, "graph.json": graph, "facts.json": facts },
    boot, line: `${toolchain} ${rows.length} issues ${ms.length} milestones ${graph.length} open in the graph`,
  };
}

export function main(argv: string[], env: Env = realEnv): number {
  const out = argv[0];
  if (argv.length !== 1 || out === undefined) {
    writeOut("usage: bun tools/typescript/src/dashboard_data.ts OUT_DIR\n");
    return 2;
  }
  const { files, boot, line } = build(env);
  for (const [name, data] of Object.entries(files)) writeFileSync(join(out, name), pyDumps(data, { indent: 0, ensureAscii: true }));
  writeOut(`${pyDumps(boot, { indent: 1, ensureAscii: true })}\n${line}\n`);
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
