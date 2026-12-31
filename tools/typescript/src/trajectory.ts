#!/usr/bin/env bun
/**
 * The forward trajectory of Verne's plan, as one JSON file for the trajectory console (#1327, layer 4;
 * ported from `tools/python/trajectory.py` by #2117, #829: the same file byte for byte).
 *
 * Everything here is derived from GitHub: the "Verne schedule" project (rank, Kind, Status, its Day
 * iterations, the estimates and actuals), the issues (milestones, labels, blockers, layer sub-issues,
 * domains and areas), the "Domain map" issue, the merged pull requests, the planning log (#1340) and the
 * open `decision` issues. Nothing is stored in the repository (docs/PLANNING.md). A plan step runs this and
 * republishes the console; between plan steps the console is not refreshed.
 *
 * The forecast is `lib/schedule.ts`'s own: its measured room a day (`capacity`: agent-hours and layers)
 * and its packing (`derive`), run for the cone's edges at the room the interquartile range of the last
 * week's days would give (`budgetForecast`). Now, Next and Later are the project's Day iterations:
 * today's, tomorrow's, and the rest (`bandsByDay`).
 *
 *     bun tools/typescript/src/trajectory.ts build/trajectory/trajectory.json \
 *         --coverage docs/design/inventory-coverage.json \
 *         --tests docs/design/julia-tests-coverage.json --edges docs/weak_edges.json --spills scratch/spill
 *
 * `--coverage FILE` adds the coverage map (#2541): the inventory's per-file counts of the statements of
 * Julia's `base/` and `stdlib/` that lower (`tools/typescript/src/inventory.ts coverage` writes FILE),
 * grouped for the console's treemap, with the measurement's commit, date and Julia version.
 *
 * `--edges FILE` (#3382, layer c) adds the two-pass planner's reasons: each queue item's `weak` (its place
 * by pass 1 and by both passes, the weak edges that moved it, in agent-hours with their reasons, and the
 * blockers holding it) and the summary `weak_edges` (`weakView`), from FILE (`docs/weak_edges.json`).
 * `--spills DIR` (with `--edges`) adds the collisions the spill log in DIR records (`lib/plan.ts`'s
 * `spillCollisions`: each `cross-conflict` entry with an `issues:` line).
 *
 * `--tests FILE` (with `--coverage`) sets Julia's own tests beside those counts (#2862): how the last
 * run of the julia_tests corpus (#2551) fared per area (`bun tools/typescript/src/julia_tests.ts coverage
 * --json FILE` writes it, from `julia_tests.ts run`'s report). Each group gets its test files' counts
 * (tests, programs extracted, agree, in the expected-pass set, known differences, differ, timeout,
 * refused, Julia's errors, skipped) and top refusal blockers; each file of Julia's code a test file is
 * mostly of, that file's; each root, its totals. `testsView` says how.
 *
 * Python parity: the file is `json.dump`'s compact form (`pyDumps`), and the numbers Python holds as
 * floats are written as it writes them (`PyFloat`): GitHub's number fields (estimates and actuals, which
 * its GraphQL gives as `1.0`), the recorded days' hours, the cone's factors and the medians.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { writeErr, writeOut } from "../lib/output.ts";
import { PyFloat, pyDumps, pyFloatRepr, pyG, pyRepr, pyRound, pyRoundTo, pyValue } from "../lib/pyrepr.ts";
import {
  actualDays, capacity, type Capacity, claimState, derive, floating, type Gh, ghCli, items as scheduleItems, localToday,
  milestoneEnds, openPrs, OWNER, parked, parkedWork, project as readProject, projectPrs, queueState, RATE_DAYS, REPO,
  type Row, SCALE, scheduled,
} from "../lib/schedule.ts";
import { BOL, byCodePoint, EOL, pyStrip, SPACE, splitLines, WORD } from "../lib/toolkit.ts";
import { adjustments, loadEdges, plan, type WeakEdges } from "../lib/plan.ts";
import { FAR } from "./schedule.ts";

export const PLAN_LOG = 1340;
/** Issue types (#1327 layer 3c): standing issues that are never work are type Log, and reports against
 * Julia or Rattle are type Upstream report, whose label says which upstream. The sets below are the
 * fallback for an issue whose type isn't set. */
export const LOG_TYPE = "Log", UPSTREAM_TYPE = "Upstream report";
export const LOGS = new Set([39, 246, PLAN_LOG]);
/** Our own repaired build of Julia (`patched-julia`) is listed with Julia. */
export const UPSTREAM: Record<string, string> = { "upstream-julia": "julia", "patched-julia": "julia", "upstream-rattle": "rattle" };
export const SHOWN_LABELS = ["decision", "epic", "bug", "parsimony", "proof-debt", "findability"];

/** What the tool reads from outside: `gh` with arguments and its JSON answer, the schedule's GitHub
 * (`lib/schedule.ts`'s GraphQL and `gh` lists), and the clock. Tests replace it. */
export interface Env {
  gh: (...args: string[]) => any;
  schedule: Gh;
  /** Now, in milliseconds. */
  now: () => number;
  /** Today's local date, `YYYY-MM-DD` (the maintainer's day). */
  today: () => string;
}

export const realEnv: Env = {
  gh: (...args) => {
    const done = spawnSync("gh", args, { encoding: "utf8", maxBuffer: 1 << 30 });
    if (done.status !== 0) throw new Error(`trajectory.ts: gh ${args.slice(0, 3).join(" ")} failed: ${(done.stderr ?? "").trim()}`);
    return JSON.parse(done.stdout);
  },
  schedule: ghCli,
  now: () => Date.now(),
  today: () => localToday(),
};

// ---- Python's text and numbers

/** Python's `\d`: a Unicode decimal digit. */
const DIGIT = String.raw`\p{Nd}`;
const ND = /^\p{Nd}$/u;

/** Python's `int()` of a run of decimal digits, of any script: each digit's place in its run of ten. */
export function pyInt(digits: string): number {
  let n = 0;
  for (const ch of digits) {
    const c = ch.codePointAt(0)!;
    let k = 0;
    while (ND.test(String.fromCodePoint(c - k - 1))) k++;
    n = n * 10 + (k % 10);
  }
  return n;
}

/** Python's `int(value)` of a JSON value: a number truncated, a string of an integer, a boolean. */
function pyIntOf(v: unknown): number {
  if (typeof v === "number") return Math.trunc(v);
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string") {
    const s = pyStrip(v);
    if (/^[+-]?\d+(?:_\d+)*$/.test(s)) return Number(s.replace(/_/g, ""));
  }
  throw new Error(`invalid literal for int(): ${JSON.stringify(v)}`);
}

/** Python's `str.split()`: on runs of whitespace, no empty parts. */
const SPACES = new RegExp(`${SPACE}+`, "u");
const words = (s: string) => s.split(SPACES).filter(Boolean);
/** Python's slice `s[:n]`, by code points. */
const head = (s: string, n: number) => [...s].slice(0, n).join("");
const length = (s: string) => [...s].length;
/** Python's `str.rstrip()`. */
const rstrip = (s: string) => s.replace(new RegExp(`${SPACE}+$`, "u"), "");
/** Python's `re.split(pattern, s, maxsplit=1)[0]`: `s` up to the first match. */
const beforeFirst = (re: RegExp, s: string) => { const m = re.exec(s); return m ? s.slice(0, m.index) : s; };

const DAY = 86_400_000;
/** A `YYYY-MM-DD` date as a day number (Python's `date.fromisoformat`, which refuses another form). */
function dayOf(iso: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || Number.isNaN(Date.parse(`${iso}T00:00:00Z`))) throw new Error(`Invalid isoformat string: '${iso}'`);
  return Date.parse(`${iso}T00:00:00Z`) / DAY;
}
const addDays = (iso: string, days: number) => new Date((dayOf(iso) + days) * DAY).toISOString().slice(0, 10);
/** `(a - b).days` of two dates. */
const daysBetween = (a: string, b: string) => dayOf(a) - dayOf(b);

// ---- Issues: types, logs and upstream reports

/** An issue's type name, or null: from GraphQL's `issueType` or a normalized `type`. */
export function typeName(issue: { issueType?: { name?: string | null } | null; type?: string | null }): string | null {
  return issue.issueType?.name || issue.type || null;
}

/** Whether an issue is a log: type Log, or with no type, one of `LOGS`. */
export function isLog(issue: { number: number; issueType?: { name?: string | null } | null; type?: string | null }): boolean {
  const kind = typeName(issue);
  return kind ? kind === LOG_TYPE : LOGS.has(issue.number);
}

/** Which upstream an issue reports against ("julia" or "rattle"), or null if it isn't an upstream
 * report: type Upstream report, or with no type, a label of `UPSTREAM`. The label says which; a report
 * with no such label counts as Julia's. */
export function upstreamOf(issue: { issueType?: { name?: string | null } | null; type?: string | null }, labels: string[]): string | null {
  const which = labels.filter(l => l in UPSTREAM).map(l => UPSTREAM[l]!);
  const kind = typeName(issue);
  if (kind) return kind === UPSTREAM_TYPE ? (which[0] ?? "julia") : null;
  return which[0] ?? null;
}

export interface Layer { number: number; title: string; url: string; done: boolean }

/** An issue of the project, with what the console shows. */
export interface Item {
  number: number; title: string; url: string; type: string | null; open: boolean; created: string;
  rank: number | null; kind: string | null; status: string | null; milestone: string | null; labels: string[];
  parent: number | null; layers: Layer[]; blockers: number[];
  queue?: number; state?: string; eta?: Eta | null;
}

const PROJECT_ITEMS = `query($id: ID!, $after: String) { node(id: $id) { ... on ProjectV2 {
          items(first: 100, after: $after, orderBy: {field: POSITION, direction: ASC}) {
            pageInfo { hasNextPage endCursor }
            nodes {
              rank: fieldValueByName(name: "Rank") { ... on ProjectV2ItemFieldNumberValue { number } }
              kind: fieldValueByName(name: "Kind") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
              status: fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
              content { ... on Issue { number title state url createdAt closedAt issueType { name } milestone { title }
                labels(first: 30) { nodes { name } }
                parent { number }
                subIssues(first: 50) { nodes { number title state url } }
                blockedBy(first: 50) { nodes { number state repository { nameWithOwner } } } } } } } } } }`;

/** Every issue in the project, in rank order, with what the console shows. */
export function projectItems(gh: Gh, proj: { id: string }): Item[] {
  const out: Item[] = [];
  let after: string | null = null;
  for (;;) {
    const data = gh.graphql(PROJECT_ITEMS, after ? { id: proj.id, after } : { id: proj.id });
    const page = data.node.items;
    for (const node of page.nodes) {
      const issue = node.content ?? {};
      if (!("number" in issue)) continue;
      out.push({
        number: issue.number, title: issue.title, url: issue.url, type: typeName(issue),
        open: issue.state === "OPEN", created: issue.createdAt,
        rank: node.rank?.number ?? null, kind: node.kind?.name ?? null, status: node.status?.name ?? null,
        milestone: issue.milestone?.title ?? null,
        labels: (issue.labels?.nodes ?? []).map((l: any) => l.name),
        parent: issue.parent?.number ?? null,
        layers: (issue.subIssues?.nodes ?? []).map((s: any) => ({ number: s.number, title: s.title, url: s.url, done: s.state !== "OPEN" })),
        blockers: (issue.blockedBy?.nodes ?? [])
          .filter((b: any) => b.state === "OPEN" && b.repository.nameWithOwner === `${OWNER}/${REPO}`)
          .map((b: any) => b.number as number).sort((a: number, b: number) => a - b),
      });
    }
    if (!page.pageInfo.hasNextPage) return out;
    after = page.pageInfo.endCursor;
  }
}

// ---- The queue and the forecast

/** How much of the queue an issue is: its open layers, or one if it has none. */
export const units = (item: { layers: { done: boolean }[] }) => Math.max(1, item.layers.filter(l => !l.done).length);

/** Each ranked item's place in the queue: the cumulative units (`units`) in rank order. */
export function placeQueue(items: { layers: { done: boolean }[]; queue?: number }[]): void {
  let doneBefore = 0;
  for (const item of items) {
    doneBefore += units(item);
    item.queue = doneBefore;
  }
}

/** `capacity`'s room times `factor`: each budget, or the task count, at least 1. */
export function scaled(cap: Capacity, factor: number): Capacity {
  if (typeof cap !== "number") return { ...cap, budget: cap.budget.map(b => Math.max(1, b * factor)) };
  return Math.max(1, pyRound(cap * factor));
}

/** The days whose agent-hours set the cone's width (`spreadOf`). */
export const SPREAD_DAYS = 7;

/** Python's `statistics.quantiles(data, n=4, method="inclusive")`. */
function quartiles(data: number[]): [number, number, number] {
  const d = [...data].sort((a, b) => a - b), n = 4, m = d.length - 1;
  const out: number[] = [];
  for (let i = 1; i < n; i++) {
    const j = Math.floor((i * m) / n), delta = (i * m) % n;
    out.push((d[j]! * (n - delta) + d[j + 1]! * delta) / n);
  }
  return out as [number, number, number];
}

/** The cone's factors from the recent days' agent-hours (`actualDays`, the last `SPREAD_DAYS`): their
 * interquartile range over their median, [third quartile, first quartile], so the band is the likely
 * range and not the worst day; [1, 1] with no hours. The days before the first with any hours are left
 * out: the record hadn't started. */
export function spreadOf(days: number[]): [number, number] {
  const start = days.findIndex(h => h);
  const kept = start < 0 ? [] : days.slice(start);
  if (kept.length < 2) return [1, 1];
  const [q1, med, q3] = quartiles(kept);
  if (!med) return [1, 1];
  return [q3 / med, q1 / med];
}

/** An ETA: the fast, measured and slow runs' days, as dates and as days from today. */
export interface Eta { from: string; mid: string; to: string; days_from: number; days_mid: number; days_to: number }

/** Each open issue's ETA and each milestone's, from `derive` at the room `cap` (`capacity`) and at it
 * times the fast and slow `factors` (`spreadOf`): {"from": the fast run's day, "mid": the measured
 * run's, "to": the slow run's}, as dates and as days from `today` (day 0 is today's iteration). Returns
 * [ETAs by number, ETAs by milestone, the ETA of the last task]. */
export function budgetForecast(rows: Row[], cap: Capacity, factors: [number, number], today: string): [Map<number, Eta>, Map<string, Eta>, Eta | null] {
  const [fast, slow] = factors;
  const runs = [fast, 1, slow].map(f => derive(rows, scaled(cap, f)));
  const at = (d: number) => addDays(today, d);
  const eta = (ds: number[]): Eta => ({ from: at(ds[0]!), mid: at(ds[1]!), to: at(ds[2]!), days_from: ds[0]!, days_mid: ds[1]!, days_to: ds[2]! });
  const byNumber = new Map(rows.map(r => [r.number, eta(runs.map(run => run.get(r.number)!))]));
  const ends = new Map<string, number[]>();
  for (const r of rows) {
    if (!r.milestone) continue;
    const was = ends.get(r.milestone) ?? [0, 0, 0];
    ends.set(r.milestone, runs.map((run, k) => Math.max(was[k]!, run.get(r.number)!)));
  }
  const tasks = rows.filter(r => !r.epic);
  const last = tasks.length ? eta(runs.map(run => Math.max(...tasks.map(r => run.get(r.number)!)))) : null;
  return [byNumber, new Map([...ends].map(([m, ds]) => [m, eta(ds)])), last];
}

/** How many open tasks (not epics) carry each estimate. */
export function coverage(rows: { epic: boolean; estimate?: number | null; est_layers?: number | null }[]) {
  const tasks = rows.filter(r => !r.epic);
  return { tasks: tasks.length, hours: tasks.filter(r => r.estimate).length, layers: tasks.filter(r => r.est_layers).length };
}

// ---- Milestones

const MILESTONE_CODE = new RegExp(String.raw`^${SPACE}*([A-Za-z]+${DIGIT}+)(?!${WORD})${SPACE}*[:.\-\u2013\u2014]?${SPACE}*([\s\S]*)$`, "u");
const NAME_BREAK = new RegExp(String.raw`${SPACE}+[\u2013\u2014\-]${SPACE}+|:${SPACE}|;${SPACE}|,${SPACE}|${SPACE}\(`, "u");
export const SHORT_WORDS = 5;

/** A milestone's short human name, for the console's labels: its title after the code ("M9 Parametric
 * types", "M9: Parametric types" -> "Parametric types"), cut at a dash, colon, comma or parenthesis
 * when that leaves more than `SHORT_WORDS` words. With no name in the title, the first clause of the
 * description, if short enough; else the code (or the whole title, with no code). */
export function shortName(title: string | null | undefined, description: string | null = ""): string {
  const m = MILESTONE_CODE.exec(title || "");
  const code = m ? m[1]! : pyStrip(title || "");
  let name = m ? pyStrip(m[2]!) : "";
  if (!m && code) return code;
  if (!name) {
    const lead = pyStrip(beforeFirst(NAME_BREAK, pyStrip(description || "").split("\n")[0]!)).replace(/\.+$/, "");
    name = lead && words(lead).length <= SHORT_WORDS ? lead : "";
  }
  if (words(name).length > SHORT_WORDS) name = pyStrip(beforeFirst(NAME_BREAK, name));
  return name || code;
}

export interface Milestone { title: string; open: number; closed: number; due: string | null; description?: string }

/** Each milestone with its ETA: `ends.get(title)` (`budgetForecast`'s), else the ETA of its last item in
 * the ranked queue. `status` says which: "done" (no open issues), "unqueued" (open issues, none of them
 * ranked in the queue), "history" (nothing measured to estimate from), "beyond" (no ETA) or "eta".
 * `left` is the units of its queued items, `queue` its last item's place, `short` its short name
 * (`shortName`), `planned` its last Day iteration in the project, as (date, title). */
export function milestoneEtas(milestones: Milestone[], queue: { number: number; milestone?: string | null; layers: { done: boolean }[]; queue?: number; eta?: any }[],
  hist: { enough: boolean }, ends?: Map<string, any> | null, planned?: Map<string, [string, string]> | null): any[] {
  const last = new Map<string, (typeof queue)[number]>(), left = new Map<string, number>();
  for (const i of queue) {
    if (i.milestone) {
      last.set(i.milestone, i);
      left.set(i.milestone, (left.get(i.milestone) ?? 0) + units(i));
    }
  }
  return milestones.map(m => {
    const it = last.get(m.title);
    const eta = ends !== undefined && ends !== null ? (ends.get(m.title) ?? null) : (it ? (it.eta ?? null) : null);
    const day = planned?.get(m.title);
    const row: any = {
      ...m, short: shortName(m.title, m.description ?? null), left: left.get(m.title) ?? 0, queue: it ? it.queue : null,
      last: it ? it.number : null, eta: it ? eta : null, planned: day ? { date: day[0], day: day[1] } : null,
    };
    row.status = !m.open ? "done" : !it ? "unqueued" : !hist.enough ? "history" : row.eta ? "eta" : "beyond";
    return row;
  });
}

// ---- The planning log and the decisions

const STEP = new RegExp(String.raw`${BOL}##${SPACE}*Plan step${SPACE}+(${DIGIT}+)${SPACE}*(?:\(([^)]*)\))?${SPACE}*:?${SPACE}*([^\n]*)${EOL}`, "u");

/** The planning log's steps, newest first: number, date, title, link and its first paragraph. */
export function planSteps(comments: { body: string; createdAt: string; url: string }[]) {
  const out: { n: number; date: string; title: string; at: string; url: string; lead: string }[] = [];
  for (const c of comments) {
    const m = STEP.exec(c.body);
    if (!m) continue;
    const rest = pyStrip(pyStrip(c.body.slice(m.index + m[0].length)).split("\n\n")[0]!);
    out.push({ n: pyInt(m[1]!), date: m[2] || c.createdAt.slice(0, 10), title: pyStrip(m[3]!), at: c.createdAt, url: c.url, lead: head(rest, 400) });
  }
  return out.sort((a, b) => b.n - a.n);
}

/** A comment that asks the maintainer a question, by its first line: "**Decision for the maintainer:
 * ...**", "**Decision needed: ...**", "**Decision: ...**", "... with a question at the end", "**Still
 * open for the maintainer ...**". An answer: "**Decision (maintainer, DATE): ...**", "**Maintainer's
 * answer ...**". */
const ASKS = new RegExp(String.raw`(?<!${WORD})question|(?<!${WORD})decision(?: for the maintainer| needed)?${SPACE}*:|still open for the maintainer`, "iu");
const ANSWERS = new RegExp(String.raw`(?<!${WORD})decision${SPACE}*\(maintainer|maintainer'?s answer`, "iu");

export const LEAD_CHARS = 240;

const firstLine = (text: string | null | undefined) => splitLines(text || "").find(line => pyStrip(line)) ?? "";

/** A post's first line as plain text, for the console: Markdown's emphasis marks dropped, cut at
 * `LEAD_CHARS`. */
export function lead(text: string | null | undefined): string {
  const line = pyStrip(firstLine(text).replace(/\*\*|__/g, ""));
  return length(line) <= LEAD_CHARS ? line : `${rstrip(head(line, LEAD_CHARS - 1))}…`;
}

interface Post { url: string; at: string | null; lead: string }

/** The console's Decisions tab: each open `decision` issue (`gh issue list --json
 * number,title,url,body,createdAt,comments`) with `question`, its latest comment that asks (`ASKS`, read
 * on the first line; the issue's own body if it asks and no comment does), and `answer`, the latest
 * that answers (`ANSWERS`), each as {"url", "at", "lead"} (`lead`) or null. `waiting` is whether the
 * question is still open: no answer since it (an issue with no question found waits too, as its label
 * says). Waiting issues first, then by the question's time, newest first. */
export function decisionsOf(issues: any[]) {
  const out = issues.map(i => {
    const posts: { url: string; at: string | null; text: string | null }[] = [{ url: i.url, at: i.createdAt ?? null, text: i.body ?? null }];
    for (const c of i.comments || []) posts.push({ url: c.url, at: c.createdAt, text: c.body ?? null });
    const asks = posts.filter(p => ASKS.test(firstLine(p.text)) && !ANSWERS.test(firstLine(p.text)));
    const answers = posts.filter(p => ANSWERS.test(firstLine(p.text)));
    const pick = (ps: typeof posts): Post | null => { const p = ps.at(-1); return p ? { url: p.url, at: p.at, lead: lead(p.text) } : null; };
    const question = pick(asks), answer = pick(answers);
    const waiting = !answer || !!(question && byCodePoint(question.at || "", answer.at || "") > 0);
    return { number: i.number, title: i.title, url: i.url, question, answer, waiting };
  });
  out.sort((a, b) => byCodePoint(b.question?.at || "", a.question?.at || ""));
  out.sort((a, b) => Number(!a.waiting) - Number(!b.waiting));
  return out;
}

// ---- Queue states and bands

/** The queue state the console shows: the project's Status, read with the older label. */
export function stateOf(item: { status: string | null; labels: string[]; blockers: number[] }): string {
  const status = (item.status || "").toLowerCase();
  if (item.labels.includes("decision")) return "decision";
  const claimed = claimState({ queue: queueState(status), labels: item.labels });
  if (claimed) return claimed;
  if (item.blockers.length) return "blocked";
  if (status === "ready") return "ready";
  return "backlog";
}

export const NOW_STATES = ["progress", "review", "decision"];

/** Each queue item's band, from `items`, a list of (number, state, its Day iteration's start date or
 * null): "now" (claimed, in review or waiting on a decision, or in today's iteration or an earlier one),
 * "next" (tomorrow's), "soon" (the day after) or "later" (after, or in none). The console's columns and
 * the domain view's "scheduled in this work" (now, next and soon) both read this. */
export function bandsByDay(items: [number, string, string | null][], today: string): Map<number, string> {
  const out = new Map<number, string>();
  for (const [number, state, start] of items) {
    const ahead = start ? daysBetween(start, today) : null;
    out.set(number, NOW_STATES.includes(state) || (ahead !== null && ahead <= 0) ? "now"
      : ahead === null || ahead > 2 ? "later" : (["next", "soon"] as const)[ahead - 1]!);
  }
  return out;
}

export const HORIZON = ["now", "next", "soon"];

// ---- The domain view

/** The domain view (#1327): domains are a Julia surface map plus tooling domains, listed with their
 * expected size in layers in the "Domain map" issue; each issue carries one `domain:<id>` label. */
export const DOMAIN_MAP_TITLE = "Domain map";
const FENCE = "```";
const DOMAIN_BLOCK = new RegExp(String.raw`${BOL}${FENCE}[ \t]*domains[ \t]*\n([\s\S]*?)${BOL}${FENCE}`, "u");
export const UNASSIGNED = "unassigned";
export const NO_AREA = "(no area)";

export interface Domain { id: string; name: any; group: any; expected: number; summary: any; basis: any }

/** The domains in a Domain map issue's body: the JSON array in its fenced `domains` block, each with
 * id, name, group ("julia" or "tooling"), expected (layers), summary and basis. [] if the body has no
 * such block. */
export function domainMap(body: string | null | undefined): Domain[] {
  const m = DOMAIN_BLOCK.exec(body || "");
  if (!m) return [];
  return (JSON.parse(m[1]!) as any[]).map(d => ({
    id: String(d.id), name: d.name || d.id, group: d.group || "tooling", expected: pyIntOf(d.expected || 0),
    summary: d.summary || "", basis: d.basis || "",
  }));
}

const REF = new RegExp(String.raw`(?<![\p{L}\p{N}_/&])#(${DIGIT}+)(?!${WORD})`, "gu");
const BODY_REF = new RegExp(String.raw`(?<!${WORD})(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?|part of|for|of)${SPACE}+#(${DIGIT}+)(?!${WORD})`, "giu");

/** The issues in `known` that a merged PR is a layer of: those its title names (`#N` as a whole token);
 * if its title names none, those its body closes, fixes or resolves, or names as "part of", "for" or
 * "of" (#1224's "Layer 4a of #1224"). A body's passing mentions ("see #1340") don't count, so a PR is
 * not a layer of every issue it cites. */
export function prRefs(pr: { title?: string | null; body?: string | null }, known: Set<number>): Set<number> {
  const found = (re: RegExp, text: string) => new Set([...text.matchAll(re)].map(m => pyInt(m[1]!)).filter(n => known.has(n)));
  const title = found(REF, pr.title || "");
  return title.size ? title : found(BODY_REF, pr.body || "");
}

const isEpicIssue = (issue: { type?: string | null; labels: string[] }) => issue.type === "Epic" || issue.labels.includes("epic");

export interface Sub { number: number; title: string; url: string; done: boolean }
/** An issue of the repository, normalized for `domains` (`repoIssues`). */
export interface Issue {
  number: number; title: string; url: string; open: boolean; reason: string | null; type: string | null;
  closed: string | null; labels: string[]; parent: number | null; subs: Sub[];
}

/** The chunks, by number, and which chunk each layer sub-issue belongs to. A chunk is one planned
 * stack: an issue that is work (not a log or an upstream report), not an epic (a container of chunks),
 * not closed as not planned, and not a layer (a sub-issue of a non-epic issue). */
export function chunksOf(issues: Issue[]): [Map<number, Issue>, Map<number, number>] {
  const by = new Map(issues.map(i => [i.number, i]));
  const chunks = new Map<number, Issue>(), layerOf = new Map<number, number>();
  for (const i of issues) {
    if (isLog(i) || upstreamOf(i, i.labels) || isEpicIssue(i) || i.reason === "NOT_PLANNED" || i.reason === "DUPLICATE") continue;
    const parent = i.parent === null ? undefined : by.get(i.parent);
    if (parent && !isEpicIssue(parent)) continue;
    chunks.set(i.number, i);
  }
  for (const [n, i] of chunks) for (const s of i.subs) layerOf.set(s.number, n);
  return [chunks, layerOf];
}

/** An issue's domain id from its `domain:<id>` label, or null. */
export function domainOf(issue: { labels: string[] }): string | null {
  const l = issue.labels.find(x => x.startsWith("domain:"));
  return l === undefined ? null : l.slice(l.indexOf(":") + 1);
}

export const areasOf = (issue: { labels: string[] }) => {
  const areas = issue.labels.filter(l => l.startsWith("area:")).sort(byCodePoint);
  return areas.length ? areas : [NO_AREA];
};

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** The domain view: each domain of `dmap` (plus Unassigned, for chunks with no domain label or one not
 * in the map) with its layers done, scheduled (open chunks in the horizon: Now, Next and Soon), pending
 * (other open chunks) and unplanned (what the expected size leaves), and its chunks by area.
 *
 * `issues` are every issue, normalized (`Issue`); `prs` the merged PRs (number, title, body, url,
 * mergedAt); `band` a queue item's band by number (`bandsByDay`); `queueInfo` a queue item's rank
 * position and forecast by number. */
export function domains(dmap: Domain[], issues: Issue[], prs: any[], band: Map<number, string>,
  queueInfo: Map<number, { queue?: number; eta?: Eta | null }>): any[] {
  const [chunks, layerOf] = chunksOf(issues);
  const prsOf = new Map<number, { number: number; title: string; url: string }[]>([...chunks.keys()].map(n => [n, []]));
  const known = new Set([...chunks.keys(), ...layerOf.keys()]);
  const sortedPrs = [...prs].sort((a, b) => byCodePoint(a.mergedAt || "", b.mergedAt || ""));
  for (const pr of sortedPrs) {
    const into = new Set([...prRefs(pr, known)].map(r => (layerOf.has(r) ? layerOf.get(r)! : r)));
    for (const n of into) prsOf.get(n)!.push({ number: pr.number, title: pr.title, url: pr.url });
  }
  const ids = dmap.map(d => d.id);
  const domOf = new Map([...chunks].map(([n, i]) => { const d = domainOf(i); return [n, d !== null && ids.includes(d) ? d : UNASSIGNED]; }));

  const doneLayers = (i: Issue) => Math.max(prsOf.get(i.number)!.length, i.subs.filter(s => s.done).length, i.open ? 0 : 1);

  const closedSizes = new Map<string, number[]>();
  for (const [n, i] of chunks) {
    if (i.open) continue;
    const d = domOf.get(n)!;
    if (!closedSizes.has(d)) closedSizes.set(d, []);
    closedSizes.get(d)!.push(doneLayers(i));
  }
  const every = [...closedSizes.values()].flat();
  const fallback = every.length ? mean(every) : 1;
  const meanOf = (d: string) => { const sizes = closedSizes.get(d); return Math.max(1, pyRound(sizes ? mean(sizes) : fallback)); };

  const rows = new Map<string, any[]>();
  for (const [n, i] of chunks) {
    const d = domOf.get(n)!;
    const done = doneLayers(i);
    let left = i.open ? i.subs.filter(s => !s.done).length : 0;
    const estimated = !!(i.open && !left);
    if (estimated) left = Math.max(1, meanOf(d) - done);
    const state = !i.open ? "done" : HORIZON.includes(band.get(n) as string) ? "scheduled" : "pending";
    const info = queueInfo.get(n) ?? {};
    if (!rows.has(d)) rows.set(d, []);
    rows.get(d)!.push({
      number: n, title: i.title, url: i.url, state, band: band.get(n) ?? null,
      layers_done: done, layers_left: left, estimated, areas: areasOf(i),
      prs: prsOf.get(n), subissues: i.subs.map(s => ({ number: s.number, title: s.title, url: s.url, done: s.done })),
      rank: info.queue ?? null, eta: info.eta ?? null, closed: i.closed ?? null,
    });
  }
  const shown: Domain[] = [...dmap, ...(rows.get(UNASSIGNED)?.length ? [{ id: UNASSIGNED, name: "Unassigned", group: "unassigned", expected: 0,
    summary: "Work with no domain label, or one not in the Domain map.", basis: "" }] : [])];
  const order: Record<string, number> = { scheduled: 0, pending: 1, done: 2 };
  return shown.map(d => {
    const cs = rows.get(d.id) ?? [];
    // Open chunks by rank (unranked last), then done ones, newest first.
    cs.sort((a, b) => byCodePoint(b.closed || "", a.closed || ""));
    cs.sort((a, b) => order[a.state]! - order[b.state]! || (a.rank ?? Infinity) - (b.rank ?? Infinity) || 0);
    const done = cs.reduce((s, c) => s + c.layers_done, 0);
    const sched = cs.filter(c => c.state === "scheduled").reduce((s, c) => s + c.layers_left, 0);
    const pending = cs.filter(c => c.state === "pending").reduce((s, c) => s + c.layers_left, 0);
    const areas = new Map<string, any[]>();
    for (const c of cs) { if (!areas.has(c.areas[0])) areas.set(c.areas[0], []); areas.get(c.areas[0])!.push(c); }
    const names = [...areas.keys()].sort((a, b) => Number(a === NO_AREA) - Number(b === NO_AREA) || byCodePoint(a, b));
    return {
      ...d, done, scheduled: sched, pending, unplanned: Math.max(0, d.expected - done - sched - pending),
      over: done + sched + pending > d.expected, mean: meanOf(d.id), chunks: cs.length,
      areas: names.map(a => ({ area: a, chunks: areas.get(a) })),
    };
  });
}

const REPO_ISSUES = `query($owner: String!, $repo: String!, $after: String) {
          repository(owner: $owner, name: $repo) { issues(first: 100, after: $after, states: [OPEN, CLOSED]) {
            pageInfo { hasNextPage endCursor }
            nodes { number title state stateReason url closedAt issueType { name }
              labels(first: 40) { nodes { name } } parent { number }
              subIssues(first: 50) { nodes { number title state url } } } } } }`;

/** Every issue in the repository, open and closed, normalized for `domains`. */
export function repoIssues(gh: Gh): Issue[] {
  const out: Issue[] = [];
  let after: string | null = null;
  for (;;) {
    const data = gh.graphql(REPO_ISSUES, after ? { owner: OWNER, repo: REPO, after } : { owner: OWNER, repo: REPO });
    const page = data.repository.issues;
    for (const i of page.nodes) {
      out.push({
        number: i.number, title: i.title, url: i.url, open: i.state === "OPEN", reason: i.stateReason ?? null,
        type: typeName(i), closed: i.closedAt ?? null, labels: i.labels.nodes.map((l: any) => l.name),
        parent: i.parent?.number ?? null,
        subs: i.subIssues.nodes.map((s: any) => ({ number: s.number, title: s.title, url: s.url, done: s.state !== "OPEN" })),
      });
    }
    if (!page.pageInfo.hasNextPage) return out;
    after = page.pageInfo.endCursor;
  }
}

/** The domains from the issue titled exactly "Domain map", or [] if there is none yet. */
export function fetchDomainMap(env: Env): Domain[] {
  const found: any[] = env.gh("issue", "list", "-R", `${OWNER}/${REPO}`, "--state", "all", "--search",
    `in:title "${DOMAIN_MAP_TITLE}"`, "--json", "number,title,body");
  const i = found.find(x => pyStrip(x.title) === DOMAIN_MAP_TITLE);
  return i ? domainMap(i.body) : [];
}

// ---- Upstream reports, Handoff and Float

export interface Parked { number: number; title: string; url: string; parked: string }

/** The ranked queue, the upstream reports and the issues in Handoff or Float, from the project's open
 * items in rank order. A log is in none of them, and nor is a layer: a sub-issue of an open issue that
 * isn't an epic, shown under its parent. A sub-issue of an epic is a task, and is in the queue. Handoff
 * and Float issues stay out of the queue and the forecast. */
export function queueOf<I extends { number: number; title: string; url: string; labels: string[]; parent: number | null; status: string | null; type?: string | null }>(openItems: I[]):
  [I[], Record<string, { number: number; title: string; url: string }[]>, Parked[]] {
  const byNumber = new Map(openItems.map(i => [i.number, i]));
  const upstream: Record<string, { number: number; title: string; url: string }[]> = {};
  for (const name of Object.values(UPSTREAM)) upstream[name] = [];
  const queue: I[] = [], parkedItems: Parked[] = [];
  for (const item of openItems) {
    const which = upstreamOf(item, item.labels);
    const parent = item.parent === null ? undefined : byNumber.get(item.parent);
    const row = { queue: queueState(item.status), labels: item.labels };
    const waits = parked(row) ?? (floating(row) ? "float" : null);
    if (which) upstream[which]!.push({ number: item.number, title: item.title, url: item.url });
    else if (waits) parkedItems.push({ number: item.number, title: item.title, url: item.url, parked: waits });
    else if (isLog(item as any) || (parent && !isEpicIssue(parent))) continue;  // a log, or a layer shown under its parent
    else queue.push(item);
  }
  return [queue, upstream, parkedItems];
}

/** The console's Handoff panel: the stacks of PRs in Handoff or Float (`stacksOf`, each PR with its
 * `parked`), the issues (`queueOf`'s third list), and `counts`: the PRs and issues in Handoff and in
 * Float, kept apart (Handoff is mergeable by the agent, Float never; FLOW.md). A PR in a stack only as
 * the base of a parked one counts in neither. */
export function handoffView(issues: { parked?: string | null }[], stacks: { base: any; main: boolean; prs: any[] }[], today: string) {
  const age = (t: string | null | undefined) => (t ? Math.max(0, daysBetween(today, t.slice(0, 10))) : null);
  const counts: Record<string, { prs: number; issues: number }> = { handoff: { prs: 0, issues: 0 }, float: { prs: 0, issues: 0 } };
  for (const st of stacks) for (const p of st.prs) if (p.parked && p.parked in counts) counts[p.parked]!.prs += 1;
  for (const i of issues) if (i.parked && i.parked in counts) counts[i.parked]!.issues += 1;
  return {
    counts,
    stacks: stacks.map(st => ({ base: st.base ?? null, main: st.main, prs: st.prs.map(p => ({
      number: p.number, title: p.title, url: p.url, author: p.author ?? null, mergeable: p.mergeable ?? null,
      parked: p.parked ?? null, age: age(p.created), base: p.base ?? null, head: p.head ?? null,
    })) })),
    issues,
  };
}

// ---- The whole file

/** Python's sort key for a milestone: its title's first character, then the number in its first word. */
function milestoneOrder(a: Milestone, b: Milestone): number {
  const key = (m: Milestone): [string, number] => {
    const first = words(m.title)[0];
    if (first === undefined) throw new Error(`trajectory: a milestone with an empty title`);
    const digits = first.replace(/\P{Nd}/gu, "");
    return [[...m.title][0]!, digits ? pyInt(digits) : 0];
  };
  const [x, y] = [key(a), key(b)];
  return byCodePoint(x[0], y[0]) || x[1] - y[1];
}

/** A number field's value as schedule.py holds it (`number_of`): an int where it is whole, else a float. */
const pyNumber = (x: number | null | undefined) => (x === null || x === undefined ? null : Number.isInteger(x) ? x : new PyFloat(x));

/** The median actuals (`actualRates`' `median`, hours and layers) as Python holds them: `statistics.median`
 * gives the middle value itself (`pyNumber`) from an odd count, and a float from an even one. */
function medianNumbers(rows: Row[], medians: (number | null)[]): (number | PyFloat | null)[] {
  const work = rows.filter(r => !r.epic && r.state !== "OPEN");
  return (["actual_h", "actual_layers"] as const).map((key, k) => {
    const m = medians[k] ?? null;
    if (m === null) return null;
    return work.filter(r => r[key]).length % 2 === 0 ? new PyFloat(m) : pyNumber(m);
  });
}

/** The console's data, from GitHub and the clock (`env`); `today` is the maintainer's day. */
/**
 * The two-pass planner's reasons (#3382, layer c), for the console: `lib/plan.ts`'s plan of the open
 * tasks under `edges`. Each queue item that carries a weak edge, waits on a blocker or moved gets
 * `weak`: its place in pass 1's order (`first`) and in both passes' (`place`), its adjustments (kind,
 * agent-hours, why) and the blockers holding it; the rest get null. The summary counts the tasks that
 * carry one and those moved `FAR` places or more, and names the radii in force.
 */
export function weakView(rows: Row[], edges: WeakEdges, defaultHours: number) {
  const adjusted = adjustments(rows, edges, new Set(rows.map(r => r.number)));
  const planned = plan(rows, adjusted, defaultHours);
  const byNumber = new Map(planned.filter(p => p.adjustments.length || p.held_by.length || p.place !== p.first)
    .map(p => [p.number, { first: p.first, place: p.place, adjustments: p.adjustments, held_by: p.held_by }]));
  const summary = {
    tasks: planned.length, carried: adjusted.size, far: FAR,
    moved_far: planned.filter(p => Math.abs(p.place - p.first) >= FAR).length,
    radii: edges.radii.filter(r => rows.some(x => x.number === r.barrier)).map(r => ({ name: r.name, barrier: r.barrier })),
  };
  return { byNumber, summary };
}

export function build(env: Env, today: string = env.today(), edges: WeakEdges | null = null): Record<string, any> {
  const gh = env.schedule, now = env.now();
  const proj = readProject(gh);
  const every = projectItems(gh, proj);
  const openItems = every.filter(i => i.open);
  const [queue, upstream, parkedIssues] = queueOf(openItems);
  // The forecast, as lib/schedule.ts makes it: its rows, its measured room, its packing.
  const srowsAll = scheduleItems(gh, proj);
  const srows = scheduled(gh, proj, srowsAll, now);
  const cap = capacity(gh, proj, null, 1, now);
  const perDay = actualDays(srowsAll, proj.actuals?.median[0] ?? null, now, SPREAD_DAYS);
  const factors = spreadOf(perDay);
  const [etas, ends, clears] = budgetForecast(srows, cap, factors, today);
  const byRow = new Map(srows.map(r => [r.number, r]));
  placeQueue(queue);
  for (const i of queue) {
    i.state = stateOf(i);
    i.eta = etas.get(i.number) ?? null;
  }
  const budgets = typeof cap === "number" ? null : cap;
  const hist = { enough: srows.length > 0, measured: budgets !== null };
  const band = bandsByDay(queue.map(i => [i.number, i.state!, byRow.get(i.number)?.iteration_start ?? null]), today);
  const planned = milestoneEnds(srows, r => (r.iteration_start ? [r.iteration_start, r.iteration as string] : null));
  const prs: any[] = env.gh("pr", "list", "-R", `${OWNER}/${REPO}`, "--state", "merged", "--limit", "3000",
    "--json", "number,title,body,url,mergedAt");
  const doms = domains(fetchDomainMap(env), repoIssues(gh), prs, band,
    new Map(queue.map(i => [i.number, { queue: i.queue, eta: i.eta }])));
  const log = env.gh("issue", "view", String(PLAN_LOG), "-R", `${OWNER}/${REPO}`, "--json", "comments");
  const waiting = parkedWork([], projectPrs(gh, proj), openPrs(gh));
  const asked: any[] = env.gh("issue", "list", "-R", `${OWNER}/${REPO}`, "--label", "decision", "--state", "open",
    "--limit", "200", "--json", "number,title,url,body,createdAt,comments");
  const milestones: Milestone[] = (env.gh("api", `repos/${OWNER}/${REPO}/milestones?state=all&per_page=100`) as any[])
    .map(m => ({ title: m.title, open: m.open_issues, closed: m.closed_issues, due: m.due_on ?? null, description: head(m.description || "", 300) }));
  const row = (n: number) => byRow.get(n);
  const weak = edges === null ? null : weakView(srows, edges, proj.actuals?.median[0] || 1);
  const out: Record<string, any> = {
    generated: `${new Date(now).toISOString().slice(0, 16)}+00:00`,
    today,
    estimate: {
      ...hist, window: RATE_DAYS,
      budget: budgets ? [...budgets.budget] : null,
      default: budgets ? medianNumbers(srowsAll, budgets.default) : null,
      per_iteration: budgets ? null : cap,
      hours_closed: new PyFloat(pyRoundTo(proj.actuals?.hours ?? 0, 1)),
      layers_merged: proj.merged ?? null, days: perDay.map(h => new PyFloat(pyRoundTo(h, 1))),
      factors: factors.map(f => new PyFloat(pyRoundTo(f, 2))), clears,
      coverage: coverage(srows), scale: [...SCALE],
    },
    steps: planSteps(log.comments),
    queue: queue.map(i => ({
      number: i.number, title: i.title, url: i.url, kind: i.kind,
      milestone: i.milestone, state: i.state, band: band.get(i.number), blockers: i.blockers,
      labels: i.labels.filter(l => SHOWN_LABELS.includes(l)),
      layers: i.layers, queue: i.queue, eta: i.eta,
      day: row(i.number)?.iteration ?? null,
      date: row(i.number)?.iteration_start ?? null,
      hours: pyNumber(row(i.number)?.estimate),
      est_layers: pyNumber(row(i.number)?.est_layers),
      ...(weak === null ? {} : { weak: weak.byNumber.get(i.number) ?? null }),
    })),
    upstream,
    handoff: handoffView(parkedIssues, waiting.stacks, today),
    domains: doms,
    milestones: milestoneEtas([...milestones].sort(milestoneOrder), queue, hist, ends, planned),
    decisions: decisionsOf(asked),
  };
  if (weak !== null) out.weak_edges = weak.summary;
  return out;
}

// ---- The coverage map

export const ROOT_NAMES: Record<string, string> = { base: "Base", stdlib: "stdlib" };

/** A gap's issue as the inventory writes it ("#2076", "#1998 (survey)", "—", "none filed"): its number,
 * or null, and whether it is a needs-survey issue. */
export function issueRef(text: string | null | undefined): [number | null, boolean] {
  const m = new RegExp(String.raw`^#(${DIGIT}+)`, "u").exec(text || "");
  return [m ? pyInt(m[1]!) : null, (text || "").includes("survey")];
}

/**
 * The conformance ladder (the maintainer, 2026-12-30: "parsable > lowerable > equivalent execution of
 * unittests"): the rungs a corpus unit (a file of Julia's code) climbs, lowest first, which the console
 * colours by one ordinal ramp. A unit has two places on it: how far it loads (`loadRung`: parse, then the
 * share of its top-level statements that lower), and, when Julia's tests of it ran, how far they agree
 * (`testRung`). They are kept apart because the data has them apart: tests of a unit can agree while it
 * doesn't lower in full (they run on Verne's own builtins), so one rung a unit would hide one or the other.
 * No data (a unit not measured, or one no test is of) is null.
 */
export const LADDER = ["not parsed", "parsed, none lowers", "lowers 1–49%", "lowers 50–74%", "lowers 75–99%", "lowers in full",
  "tests run, none agree", "tests partly agree", "tests all agree"];
export function loadRung(statements: number, lower: number, parsed = true): number {
  if (!parsed) return 0;
  if (lower === statements) return 5;
  if (lower === 0) return 1;
  return lower / statements < 0.5 ? 2 : lower / statements < 0.75 ? 3 : 4;
}
export function testRung(t: { extracted: number; agree: number } | undefined): number | null {
  if (t === undefined || t.extracted === 0) return null;
  return t.agree === 0 ? 6 : t.agree < t.extracted ? 7 : 8;
}

/** The coverage map's data from the inventory's export: each root (Base, stdlib), its groups (a Base
 * folder, a stdlib package) and their files, each with its statements and the statements that lower,
 * the files' top gaps as indices into `gaps`, and the age of the measurement in days. A stdlib package
 * the export's `packages` calls external (its source is fetched, not in Julia's tree) is `external`. Each
 * file, group and root has its `ladder`: [its load rung, its tests' rung or null], `testsView` setting the second
 * (a group's and a root's roll up their files: the share of all their statements that lower, of all their tests that agree);
 * `ladder` names the rungs. A root is any part of the corpus (Base, the stdlib; later, packages). */
export function coverageView(cov: any, today: string): any {
  for (const k of ["measured", "verne", "julia", "roots", "gaps", "files"]) {
    if (!(k in cov)) throw new Error(`coverage: no ${pyRepr(k)}`);
  }
  const roots = new Map<string, Map<string, any[]>>();
  for (const [root, group, path, n, low, gaps, parse] of cov.files) {
    if (!(root in cov.roots)) throw new Error(`coverage: ${path}'s root ${pyRepr(root)} isn't in roots`);
    if (!(0 <= low && low <= n) || gaps.some(([g]: number[]) => !(0 <= g! && g! < cov.gaps.length))) {
      throw new Error(`coverage: ${path}'s counts or gaps are out of range`);
    }
    if (!roots.has(root)) roots.set(root, new Map());
    const groups = roots.get(root)!;
    if (!groups.has(group)) groups.set(group, []);
    // A file that doesn't parse clean has its parse errors (-1: no answer); a clean one has none.
    const unparsed = typeof parse === "number" && parse !== 0;
    groups.get(group)!.push({ path, name: path.slice(path.lastIndexOf("/") + 1), statements: n, lower: low, gaps: gaps.map((g: any[]) => [...g]),
      ...(unparsed ? { parse } : {}), ladder: [loadRung(n, low, !unparsed), null] });
  }
  const total = (xs: { statements: number; lower: number }[]) =>
    [xs.reduce((s, x) => s + x.statements, 0), xs.reduce((s, x) => s + x.lower, 0)] as const;
  const outRoots: any[] = [];
  for (const [root, meta] of Object.entries<any>(cov.roots)) {
    const groups: any[] = [];
    const named = [...(roots.get(root) ?? new Map<string, any[]>())].sort((a, b) => byCodePoint(a[0].toLowerCase(), b[0].toLowerCase()));
    for (const [name, files] of named) {
      files.sort((a: any, b: any) => b.statements - a.statements || byCodePoint(a.path, b.path));
      const [n, low] = total(files);
      // A stdlib package outside Julia's tree (`packages`' "external") has no source at Julia's commit.
      const parsed = files.some((f: any) => !("parse" in f));
      // A corpus package (#4082) has its pin: its release, repository and commit.
      groups.push({ name, statements: n, lower: low, files, ...(meta.packages?.[name] === "external" ? { external: true } : {}),
        ...(meta.pins?.[name] ? { pin: meta.pins[name] } : {}), ladder: [loadRung(n, low, parsed), null] });
    }
    groups.sort((a, b) => b.statements - a.statements || byCodePoint(a.name, b.name));
    const [n, low] = total(groups);
    // A root with `packages` holds a library per group (the stdlib); one without is one library (Base).
    // A root whose packages name their own sets (#4082) has `library_sets`: each package's, measured or not.
    outRoots.push({ id: root, name: ROOT_NAMES[root] ?? root, module: meta.module ?? null, packaged: meta.packages != null, statements: n, lower: low, groups,
      not_measured: meta.not_measured || {}, ...(meta.sets ? { library_sets: meta.sets } : {}), ladder: [loadRung(n, low, groups.length === 0 || groups.some(g => g.ladder[0] !== 0)), null] });
  }
  // A third item is the gap's refusal code (#2544), when it has one.
  const gaps = (cov.gaps as any[]).map(([name, issue, ...code]) => {
    const [number, survey] = issueRef(issue);
    return { name, issue: number, survey, code: code.length ? code[0] : null };
  });
  return { measured: cov.measured, age_days: daysBetween(today, cov.measured), verne: cov.verne, julia: cov.julia,
    julia_commit: cov.julia_commit ?? null, ladder: LADDER, gaps, roots: outRoots, issues_url: `https://github.com/${OWNER}/${REPO}/issues/` };
}

/** The verdicts of a program julia_tests.ts extracted: they sum to `extracted`, which with `skipped` is `tests`. */
export const RAN_VERDICTS = ["agree", "known", "differ", "timeout", "refused", "julia_error", "no_throw"];
const NEEDED_COUNTS = ["tests", "extracted", "skipped", "passing", ...RAN_VERDICTS];
const TEST_KEYS = ["measured", "verne", "julia", "julia_commit", "counts", "totals", "roots", "areas", "files", "unmapped"];

/** Julia's own tests on the coverage map (#2862): `cov` is `coverageView`'s result, changed in place;
 * `tests` is `julia_tests.ts coverage --json`'s export. Each group a test area names gets `tests`, its
 * counts with its top blockers (`[blocker, programs, issues]`) and how many test files; each file of
 * Julia's code that test files are of, their counts summed; each root, its totals. The measurement (with
 * its Julia commit, which the console links test files at) goes in `cov.tests`, with the areas that name no group of the map (`orphans`) and the test files no area
 * holds (`unmapped`).
 *
 * The tests' map is presubmit's, so it is on the reference Julia; the inventory's export is measured by
 * hand and can lag a change of reference (#3292). Measured on another Julia, the map is kept and marked
 * stale, `cov.stale`: the map's Julia and the tests' (the reference), which the console shows beside the
 * map's date. Its files are matched by path, which a new Julia rarely moves. */
export function testsView(cov: any, tests: any, today: string): any {
  for (const k of TEST_KEYS) if (!(k in tests)) throw new Error(`tests: no ${pyRepr(k)}`);
  if (cov.julia_commit && tests.julia_commit !== cov.julia_commit) {
    cov.stale = { julia: cov.julia, julia_commit: cov.julia_commit, reference: tests.julia, reference_commit: tests.julia_commit };
  }
  const keys: string[] = Array.isArray(tests.counts) ? [...tests.counts] : Object.keys(tests.counts);
  const sortedKeys = JSON.stringify([...keys].sort(byCodePoint));
  const counts = (c: Record<string, any>, what: string): Record<string, number> => {
    const isInt = (v: unknown) => typeof v === "boolean" || (typeof v === "number" && Number.isInteger(v));
    if (JSON.stringify(Object.keys(c).sort(byCodePoint)) !== sortedKeys || !NEEDED_COUNTS.every(k => keys.includes(k))
      || Object.values(c).some(v => !isInt(v) || v < 0)) {
      throw new Error(`tests: ${what}'s counts aren't the export's ${pyValue(keys)}`);
    }
    if (RAN_VERDICTS.reduce((s, k) => s + c[k], 0) !== c.extracted || c.extracted + c.skipped !== c.tests || c.passing > c.tests) {
      throw new Error(`tests: ${what}'s counts don't add up`);
    }
    return { ...c };
  };
  const groups = new Map<string, any>();
  for (const r of cov.roots) for (const g of r.groups) groups.set(`${r.id}\0${g.name}`, g);
  const files = new Map<string, any>();
  for (const g of groups.values()) for (const f of g.files) files.set(f.path, f);
  const orphans: string[] = [];
  for (const a of tests.areas) {
    const c = counts(a.counts, `${a.root}:${a.group}`);
    const g = groups.get(`${a.root}\0${a.group}`);
    if (g === undefined) {
      orphans.push(`${a.root}:${a.group}`);
      continue;
    }
    g.tests = { ...c, files: a.files, blockers: a.blockers.map((b: any) => [b.blocker, b.programs, b.issues]) };
    g.ladder[1] = testRung(g.tests);
  }
  for (const t of tests.files) {
    const c = counts(t.counts, t.test);
    const f = typeof t.file === "string" ? files.get(t.file) : undefined;
    if (f === undefined) continue;
    if (!("tests" in f)) f.tests = { ...Object.fromEntries(keys.map(k => [k, 0])), of: [] };
    for (const k of keys) f.tests[k] += c[k];
    f.tests.of.push(t.test);
    f.ladder[1] = testRung(f.tests);
  }
  for (const r of cov.roots) {
    if (!(r.id in tests.roots)) continue;
    r.tests = counts(tests.roots[r.id], r.id);
    r.ladder[1] = testRung(r.tests);
  }
  cov.tests = { measured: tests.measured, age_days: daysBetween(today, tests.measured), verne: tests.verne,
    julia: tests.julia, julia_commit: tests.julia_commit, totals: counts(tests.totals, "the totals"), orphans: orphans.sort(byCodePoint), unmapped: [...tests.unmapped] };
  if (tests.stdlib_reach !== undefined) reachView(cov, tests.stdlib_reach);
  return cov;
}

/**
 * How far `using PKG` gets through each stdlib package (#3236 layer 3), from the tests' export's
 * `stdlib_reach` (`stdlib_reach.ts`, #3210): each stdlib group of the map gets its package's `reach`
 * ({ran, total} and, where it stops, {stop, at, statement}), and `cov.tests.reach` sums them: the packages
 * measured, those that load in full, and those the map has no group for.
 */
export function reachView(cov: any, rows: any): void {
  if (!Array.isArray(rows)) throw new Error("tests: stdlib_reach isn't a list");
  const groups = new Map<string, any>();
  for (const r of cov.roots) if (r.id === "stdlib") for (const g of r.groups) groups.set(g.name, g);
  const missing: string[] = [];
  let loads = 0;
  for (const row of rows) {
    const ok = typeof row?.pkg === "string" && Number.isInteger(row.ran) && Number.isInteger(row.total) && row.ran >= 0 && row.ran <= row.total;
    if (!ok) throw new Error(`tests: a stdlib_reach row isn't {pkg, ran, total}: ${JSON.stringify(row)}`);
    const reach: any = { ran: row.ran, total: row.total };
    for (const k of ["stop", "at", "statement"]) if (typeof row[k] === "string") reach[k] = row[k];
    if (reach.stop === undefined) loads++;
    const g = groups.get(row.pkg);
    if (g === undefined) missing.push(row.pkg);
    else g.reach = reach;
  }
  cov.tests.reach = { packages: rows.length, loads, missing: missing.sort(byCodePoint) };
}

/**
 * The console's coverage as libraries and sets (the maintainer, 2026-12-30: "treat `stdlib` as a
 * set-selector operation over libraries that we may add more to"): `cov` (`coverageView`'s, with
 * `testsView`'s) becomes a flat list of libraries, each naming the sets it is in, and the sets. A root
 * whose export has `packages` (the stdlib) gives a library per package, with its files; any other root
 * (Base) is one library, its own folder's files its files and its other folders its `folders`, each by
 * its last name with its `path`. A library has its statements and those that lower, its `ladder`, its
 * tests (a package's area's; Base's root totals), and a package its `reach`, `external` and `pin`. A set has
 * its name, the module its libraries are lowered as, its libraries' count, and what wasn't measured.
 * A root is a set, its id, unless its packages name their own sets (`library_sets`: the corpus's
 * packages, #4082): then each of those is a set, in the order the packages first name them, `deps` last,
 * and a library may be in several. Nothing here names Base.
 */
export function libraryView(cov: any): any {
  const { roots, ...rest } = cov;
  const libraries: any[] = [];
  const sets: any[] = [];
  const counts = (x: any) => ({ statements: x.statements, lower: x.lower, ladder: x.ladder, ...(x.tests ? { tests: x.tests } : {}) });
  for (const r of roots) {
    const before = libraries.length;
    const own: Record<string, string[]> | undefined = r.library_sets;
    if (r.packaged) {
      for (const g of r.groups) {
        libraries.push({ name: g.name, sets: own?.[g.name] ?? [r.id], module: r.module, ...counts(g), ...(g.reach ? { reach: g.reach } : {}),
          ...(g.external ? { external: true } : {}), ...(g.pin ? { pin: g.pin } : {}), folders: [], files: g.files });
      }
    } else {
      const own = r.groups.find((g: any) => g.name === `${r.id}/`);
      const folders = r.groups.filter((g: any) => g !== own).map((g: any) => ({
        name: g.name.replace(new RegExp(`^${r.id}/`), "").replace(/\/$/, "") || g.name, path: g.name, ...counts(g), files: g.files }));
      libraries.push({ name: r.name, sets: [r.id], module: r.module, ...counts(r), folders, files: own ? own.files : [] });
    }
    if (own === undefined) {
      sets.push({ id: r.id, name: r.id, module: r.module, libraries: libraries.length - before, not_measured: r.not_measured });
      continue;
    }
    const named = [...new Set(Object.values(own).flat())];
    const order = [...named.filter((x) => x !== "deps"), ...named.filter((x) => x === "deps")];
    const mine = libraries.slice(before);
    for (const id of order) {
      const unmeasured = Object.entries<string>(r.not_measured).filter(([p]) => own[p]?.includes(id));
      sets.push({ id, name: id, module: r.module, libraries: mine.filter((l) => l.sets.includes(id)).length, not_measured: Object.fromEntries(unmeasured) });
    }
  }
  return { ...rest, sets, libraries };
}

// ---- The command

export function main(argv: string[], env: Env = realEnv): number {
  let args = [...argv];
  const option = (name: string): string | null => {
    const k = args.indexOf(name);
    if (k < 0) return null;
    const value = args[k + 1];
    if (value === undefined) throw new Error(`trajectory.ts: ${name} needs a file`);
    args = [...args.slice(0, k), ...args.slice(k + 2)];
    return value;
  };
  const covPath = option("--coverage");
  const edgesPath = option("--edges");
  const spillsPath = option("--spills");
  const testsPath = option("--tests");
  if (testsPath !== null && covPath === null) {
    writeErr("trajectory.ts: --tests sets the tests on the coverage map: give --coverage too\n");
    return 1;
  }
  const path = args[0] ?? "build/trajectory/trajectory.json";
  mkdirSync(dirname(path), { recursive: true });
  let cov: any = null;
  if (covPath !== null) {  // read first, so that a bad file stops the build before its GitHub calls
    cov = coverageView(JSON.parse(readFileSync(covPath, "utf8")), env.today());
    if (testsPath !== null) testsView(cov, JSON.parse(readFileSync(testsPath, "utf8")), env.today());
  }
  // Read first too: a bad weak edges' file stops the build before its GitHub calls.
  const edges = edgesPath === null ? null : loadEdges(edgesPath, spillsPath);
  const data = build(env, env.today(), edges);
  if (cov !== null) data.coverage = libraryView(cov);
  writeFileSync(path, pyDumps(data, { separators: [",", ":"], ensureAscii: true }));
  const e = data.estimate;
  const room = e.budget ? `${pyG(e.budget[0])} agent-hours and ${pyG(e.budget[1])} layers a day` : `${e.per_iteration} tasks a day`;
  const waiting = data.decisions.filter((d: any) => d.waiting).length;
  const upstream = Object.values<any[]>(data.upstream).reduce((s, v) => s + v.length, 0);
  let out = `${path}: ${data.queue.length} queued, ${upstream} upstream, ${data.steps.length} plan steps, ${waiting} decisions waiting, `
    + `room ${room}, cone x${pyFloatRepr(e.factors[1].value)}..x${pyFloatRepr(e.factors[0].value)}, `
    + `queue clears day ${e.clears ? e.clears.days_mid : "None"}; estimates on `
    + `${e.coverage.hours}/${e.coverage.tasks} tasks (hours), ${e.coverage.layers} (layers)\n`;
  if (data.weak_edges) {
    const w = data.weak_edges;
    out += `weak edges: ${w.carried} of ${w.tasks} tasks carry one, ${w.moved_far} moved ${w.far} places or more; radii in force: `
      + `${w.radii.length ? w.radii.map((r: any) => `#${r.barrier}`).join(", ") : "none"}\n`;
  }
  if (cov !== null) {
    out += `coverage: ${cov.roots.map((r: any) => `${r.name} ${r.lower}/${r.statements} statements lower`).join("; ")}`
      + `, measured ${cov.measured} at ${cov.verne}\n`;
    if (cov.stale) {
      const st = cov.stale;
      out += `coverage: stale, measured on Julia ${st.julia} (${head(st.julia_commit, 10)}); the reference is `
        + `${st.reference} (${head(st.reference_commit, 10)}): regenerate it with tools/typescript/src/inventory.ts (#3292)\n`;
    }
    if (cov.tests) {
      const t = cov.tests.totals;
      out += `julia tests: ${t.agree} of ${t.extracted} programs agree (${t.passing} in the expected-pass set), `
        + `${t.refused} refused, measured ${cov.tests.measured} at ${cov.tests.verne}\n`;
    }
  }
  writeOut(out);
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
