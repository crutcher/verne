/**
 * The two-pass planner (#3382; docs/PLANNING.md, "Two passes"): the order of the open work, feasible by
 * the known dependency graph and ranked by weak edges of risk and uncertainty.
 *
 * - **Pass 1, the known graph.** GitHub's blocked-by links (`Row.blockers`), as `derive` reads them:
 *   hard constraints. Nothing is ordered before an open blocker in the queue.
 * - **Pass 2, the weak edges.** Each one moves an item along the queue by a number of agent-hours, and
 *   never changes what is feasible. Agent-hours are the currency of every kind, so the kinds add up:
 *   - `radius`: a foundational change's blast radius. While its barrier issue (a sequence point, #3379)
 *     is open, an item in the radius is pushed back by the migration it would need if built now. It is
 *     in the radius by a `radius:N` label, N being the barrier, with weight 1, or by an `area:*` label
 *     that the file weighs. The barrier, the change's issues, their sub-issues, and items the barrier
 *     already blocks in pass 1 are left out.
 *   - `lowering`: the soft lowering → eval edge (#3382, comment of 2026-12-28). A lowering item is pulled
 *     forward by the hours its uncertainty about tree and XCode semantics is worth, set by its
 *     `eval-impact:high` or `eval-impact:low` label. Without one it counts as unknown, which the file
 *     weighs like high until a survey settles it.
 *   - `payback`: meta work that pays for itself. An item with `Saves (h/day)` whose `Estimate (h)` pays back
 *     within the horizon is pulled forward by its net saving over the horizon:
 *     saves × horizon days − estimate.
 *   - `collision`: expected spillage between items that edit the same hot files (`scratch/spill/`'s
 *     cross-conflict entries measure it). In each group the file names, the first item in the queue
 *     keeps its place, and every later one is pushed back by the group's hours, out of its way. The
 *     spill log's own groups join them (`loadEdges`, `spillCollisions`): each `cross-conflict` entry
 *     with an `issues:` line, by the minutes it lost decayed by its age, as a proxy for the expected
 *     cost (#3412): minutes × 0.5^(age in days / `spill_half_life_days`), summed over the entries that
 *     name the same issues. A collision that stops recurring fades within about a week.
 *   - `coupling`: a directed edge of rework risk (#3687, the maintainer's answer of 2026-12-30;
 *     docs/PLANNING.md, "Optimizers follow semantics"). While one of the `from` issues of a group is
 *     open, each `to` item is pushed back by the group's hours: the expected rework if it were built
 *     before the change it leans on. The `from` items never move, wherever they rank: unlike a
 *     collision, the edge has a direction, so semantic work is never pushed behind an optimizer.
 *   - `inherited`: a blocker takes its dependents' pull (#3412). Pulling an item forward is worthless
 *     while its blockers stay put, so a blocker's pull is at least the largest pull among its
 *     transitive dependents in the queue: the max, not the sum, so a hub doesn't run away. The edge is
 *     the difference, named after the dependent it comes from. Pushes don't propagate; holding a
 *     dependent back is pass 1's job.
 * - **The order.** Each open task has a start on the queue's time axis: the summed hours of the tasks
 *   ranked before it, each costing its `Estimate (h)` or the default. Its key is that start plus its
 *   pushes minus its pulls. The order takes, again and again, the item with the least key among those
 *   whose blockers in the queue are all placed: feasible by pass 1, ranked by pass 2. Ties keep the rank
 *   order. Epics take no place, as in `derive`.
 *
 * The weak edges' policy is the input file, `docs/weak_edges.json` (`parseEdges` checks it). The facts
 * are on the issues: labels, blocked-by links, the project's fields.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Row } from "./schedule.ts";

export type Kind = "radius" | "lowering" | "payback" | "collision" | "coupling" | "inherited";

export interface Radius {
  /** What the change is, for the report. */
  name: string;
  /** The sequence-point issue: the radius holds while it is open. */
  barrier: number;
  /** The change's issues (epics or tasks); they and their sub-issues are the change itself. */
  change: number[];
  /** The migration an item fully in the radius would need, in agent-hours. */
  migration_hours: number;
  /** `area:*` labels in the radius, each with its share of `migration_hours` (0 to 1). */
  areas: Record<string, number>;
}

export interface WeakEdges {
  radii: Radius[];
  lowering: {
    /** Title prefixes (before the first colon, split at commas) that make an item a lowering item. */
    prefixes: string[];
    /** Labels that make an item a lowering item. */
    labels: string[];
    /** The pull, in agent-hours, for each `eval-impact:` level; `unknown` is an item with no label. */
    pull_hours: { high: number; low: number; unknown: number };
  };
  payback: { horizon_days: number };
  collisions: { issues: number[]; hours: number; why: string }[];
  /** Directed rework risk: while an issue of `from` is open, each of `to` is pushed back by `hours`. */
  couplings: { from: number[]; to: number[]; hours: number; why: string }[];
  /** The half-life, in days, of a spill-log collision's push (`spill_half_life_days`, 3 by default). */
  spill_half_life_days: number;
}

/** `spill_half_life_days` when the file doesn't give it (#3412). */
export const SPILL_HALF_LIFE_DAYS = 3;

/** The fields the planner reads of an open issue (a `Row`'s). */
export type PlanRow = Pick<Row, "number" | "title" | "labels" | "epic" | "blockers" | "estimate" | "saves" | "subs">;

export interface Adjustment { kind: Kind; hours: number; why: string }

export interface Planned {
  number: number; title: string;
  /** 1-based places among the tasks: in the rank order; in pass 1's order alone (the rank order, each
   * task after its blockers); and in the planned order, both passes. */
  rank: number; first: number; place: number;
  /** The start on the queue's time axis in the rank order, and the key it is ordered by. */
  start: number; key: number;
  adjustments: Adjustment[];
  /** Blockers in the queue that keep it later than its key would put it. */
  held_by: number[];
}

const fail = (path: string, what: string): never => { throw new Error(`weak edges: ${path}: ${what}`); };
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const hours = (x: unknown, path: string): number =>
  (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : fail(path, "must be a number of hours, 0 or more"));
const issue = (x: unknown, path: string): number => (Number.isInteger(x) && (x as number) > 0 ? (x as number) : fail(path, "must be an issue number"));
const issues = (x: unknown, path: string): number[] =>
  (Array.isArray(x) ? x.map((n, i) => issue(n, `${path}[${i}]`)) : fail(path, "must be a list of issue numbers"));
const strings = (x: unknown, path: string): string[] =>
  (Array.isArray(x) && x.every(s => typeof s === "string") ? (x as string[]) : fail(path, "must be a list of strings"));
const text = (x: unknown, path: string): string => (typeof x === "string" && x.trim() ? x : fail(path, "must be a non-empty string"));

function known(o: Record<string, unknown>, keys: string[], path: string) {
  for (const k of Object.keys(o)) if (!keys.includes(k) && !k.startsWith("//")) fail(`${path}.${k}`, `unknown key (expected ${keys.join(", ")}; a "//" key is a comment)`);
}

/** The weak edges' file, checked: every key known (a key starting `//` is a comment), every number of
 * hours 0 or more, every share between 0 and 1. Throws, naming the first bad path. */
export function parseEdges(source: string): WeakEdges {
  let raw: unknown;
  try { raw = JSON.parse(source); } catch (e) { return fail("(file)", `not JSON: ${(e as Error).message}`); }
  if (!isObject(raw)) fail("(file)", "must be an object");
  const o = raw as Record<string, unknown>;
  known(o, ["radii", "lowering", "payback", "collisions", "couplings", "spill_half_life_days"], "");
  const radii = (Array.isArray(o.radii) ? o.radii : fail(".radii", "must be a list")).map((r, i): Radius => {
    const p = `.radii[${i}]`;
    if (!isObject(r)) fail(p, "must be an object");
    const x = r as Record<string, unknown>;
    known(x, ["name", "barrier", "change", "migration_hours", "areas"], p);
    if (!isObject(x.areas)) fail(`${p}.areas`, "must be an object of label to share");
    const areas: Record<string, number> = {};
    for (const [label, share] of Object.entries(x.areas as Record<string, unknown>)) {
      if (label.startsWith("//")) continue;
      if (typeof share !== "number" || !(share >= 0 && share <= 1)) fail(`${p}.areas.${label}`, "must be a share from 0 to 1");
      areas[label] = share as number;
    }
    return { name: text(x.name, `${p}.name`), barrier: issue(x.barrier, `${p}.barrier`), change: issues(x.change, `${p}.change`),
      migration_hours: hours(x.migration_hours, `${p}.migration_hours`), areas };
  });
  if (!isObject(o.lowering)) fail(".lowering", "must be an object");
  const l = o.lowering as Record<string, unknown>;
  known(l, ["prefixes", "labels", "pull_hours"], ".lowering");
  if (!isObject(l.pull_hours)) fail(".lowering.pull_hours", "must be an object with high, low and unknown");
  const ph = l.pull_hours as Record<string, unknown>;
  known(ph, ["high", "low", "unknown"], ".lowering.pull_hours");
  const lowering = { prefixes: strings(l.prefixes, ".lowering.prefixes"), labels: strings(l.labels, ".lowering.labels"),
    pull_hours: { high: hours(ph.high, ".lowering.pull_hours.high"), low: hours(ph.low, ".lowering.pull_hours.low"),
      unknown: hours(ph.unknown, ".lowering.pull_hours.unknown") } };
  if (!isObject(o.payback)) fail(".payback", "must be an object");
  const pb = o.payback as Record<string, unknown>;
  known(pb, ["horizon_days"], ".payback");
  const payback = { horizon_days: hours(pb.horizon_days, ".payback.horizon_days") };
  const collisions = (Array.isArray(o.collisions) ? o.collisions : fail(".collisions", "must be a list")).map((c, i) => {
    const p = `.collisions[${i}]`;
    if (!isObject(c)) fail(p, "must be an object");
    const x = c as Record<string, unknown>;
    known(x, ["issues", "hours", "why"], p);
    const group = issues(x.issues, `${p}.issues`);
    if (group.length < 2) fail(`${p}.issues`, "must name two issues or more");
    return { issues: group, hours: hours(x.hours, `${p}.hours`), why: text(x.why, `${p}.why`) };
  });
  const couplings = (o.couplings === undefined ? [] : Array.isArray(o.couplings) ? o.couplings : fail(".couplings", "must be a list")).map((c, i) => {
    const p = `.couplings[${i}]`;
    if (!isObject(c)) fail(p, "must be an object");
    const x = c as Record<string, unknown>;
    known(x, ["from", "to", "hours", "why"], p);
    const from = issues(x.from, `${p}.from`), to = issues(x.to, `${p}.to`);
    if (!from.length) fail(`${p}.from`, "must name an issue or more");
    if (!to.length) fail(`${p}.to`, "must name an issue or more");
    const both = to.find(n => from.includes(n));
    if (both !== undefined) fail(`${p}.to`, `#${both} is in from too`);
    return { from, to, hours: hours(x.hours, `${p}.hours`), why: text(x.why, `${p}.why`) };
  });
  const halfLife = o.spill_half_life_days === undefined ? SPILL_HALF_LIFE_DAYS : hours(o.spill_half_life_days, ".spill_half_life_days");
  if (!(halfLife > 0)) fail(".spill_half_life_days", "must be more than 0 days");
  return { radii, lowering, payback, collisions, couplings, spill_half_life_days: halfLife };
}

/** A collision group, as `collisions` in the weak edges' file has them. */
export type Collision = WeakEdges["collisions"][number];

/**
 * The collisions a spill log records (#3382): each `kind: cross-conflict` entry of `scratch/spill/`
 * with an `issues:` line naming two issues or more (`#2874 #3403`; bare numbers when the line has no
 * `#`) is pushed by the time it cost: its `minutes lost:` line, or its `cost:` line (`25 min`, `1.5 h`),
 * decayed by its age (#3412): × 0.5^(age in days / `halfLifeDays`), the age running from its `when:`
 * or `date:` (a day, read as midnight UTC) to `now`. An undated entry, or one dated after `now`, is not
 * decayed. Entries naming the same issues are one group, their hours summed, to a hundredth.
 * The fields may sit in `---` front matter (spill.ts's form) or as `key: value` lines at the top
 * (the hand-written form). An entry without an `issues:` line, or with no cost, gives no edge: past
 * entries name PRs, not issues, in free text. `files` are the entries' names and texts.
 */
export function spillCollisions(files: { name: string; text: string }[], now: Date, halfLifeDays = SPILL_HALF_LIFE_DAYS): Collision[] {
  const groups = new Map<string, { issues: number[]; hours: number; whys: string[] }>();
  for (const { name, text } of files) {
    const fields = new Map<string, string>();
    for (const line of text.replace(/^---\n/, "").split("\n")) {
      if (line === "---" || line.trim() === "") { if (fields.size) break; continue; }
      const m = /^([a-z][a-z ]*):\s*(.*)$/i.exec(line);
      if (!m) break;
      fields.set(m[1]!.trim().toLowerCase(), m[2]!.trim());
    }
    if (fields.get("kind") !== "cross-conflict") continue;
    const said = fields.get("issues") ?? "";
    // `#N` where the line has any, so a stray number in a note ("B107") isn't read as an issue.
    const found = [...said.matchAll(said.includes("#") ? /#(\d+)\b/g : /\b(\d+)\b/g)].map(m => Number(m[1]));
    const issues = [...new Set(found)].filter(n => n > 0);
    if (issues.length < 2) continue;
    const minutes = spillMinutes(fields);
    if (minutes === null || minutes <= 0) continue;
    const day = /(\d{4})-(\d{2})-(\d{2})/.exec(fields.get("when") ?? fields.get("date") ?? "");
    const age = day ? Math.max(0, (now.getTime() - Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3]))) / 86_400_000) : 0;
    const where = fields.get("files") ?? fields.get("file") ?? fields.get("shared files");
    const n = /^(\d+)/.exec(name)?.[1];
    const key = [...issues].sort((a, b) => a - b).join(" ");
    const g = groups.get(key) ?? { issues, hours: 0, whys: [] };
    g.hours += minutes * 0.5 ** (age / halfLifeDays) / 60;
    g.whys.push(`spill ${n ?? name} (${round(minutes)} min, ${day ? `${round(age)} d old` : "undated"})`
      + (where ? `: ${where.length > 80 ? where.slice(0, 79) + "…" : where}` : ""));
    groups.set(key, g);
  }
  return [...groups.values()].map(g => ({ issues: g.issues, hours: round(g.hours), why: g.whys.join("; ") })).filter(c => c.hours > 0);
}

/** An entry's cost in minutes: `minutes lost: ~25 (…)`, or `cost: 25 min` / `1.5 h`; null if none. */
function spillMinutes(fields: Map<string, string>): number | null {
  const minutes = /(\d+(?:\.\d+)?)/.exec(fields.get("minutes lost") ?? "");
  if (minutes) return Number(minutes[1]);
  const cost = /(\d+(?:\.\d+)?)\s*(h|hours?|m|min|minutes?)\b/i.exec(fields.get("cost") ?? "");
  if (cost) return Number(cost[1]) * (cost[2]!.toLowerCase().startsWith("h") ? 60 : 1);
  return null;
}

/** The weak edges' file at `path`, with the collisions of the spill log in `spills` (a folder; null for
 * none, and a folder that doesn't exist gives none) after the hand-entered ones, decayed to `now` (the
 * build time). */
export function loadEdges(path: string, spills: string | null, now: Date = new Date()): WeakEdges {
  const edges = parseEdges(readFileSync(path, "utf8"));
  if (spills === null || !existsSync(spills)) return edges;
  const files = readdirSync(spills).filter(f => f.endsWith(".md")).sort()
    .map(f => ({ name: f, text: readFileSync(join(spills, f), "utf8") }));
  return { ...edges, collisions: [...edges.collisions, ...spillCollisions(files, now, edges.spill_half_life_days)] };
}

/** Whether an item is lowering work: a title prefix (before the first colon, split at commas) or a label. */
export function isLowering(row: PlanRow, edges: WeakEdges): boolean {
  const colon = row.title.indexOf(":");
  const prefixes = colon < 0 ? [] : row.title.slice(0, colon).split(",").map(s => s.trim().toLowerCase());
  return prefixes.some(p => edges.lowering.prefixes.includes(p)) || row.labels.some(l => edges.lowering.labels.includes(l));
}

/** An item's `eval-impact:` level, or "unknown" with none (or two). */
export function evalImpact(row: PlanRow): "high" | "low" | "unknown" {
  const levels = row.labels.filter(l => l === "eval-impact:high" || l === "eval-impact:low");
  return levels.length === 1 ? (levels[0]!.slice("eval-impact:".length) as "high" | "low") : "unknown";
}

const round = (x: number) => Math.round(x * 100) / 100;

/**
 * Pass 2: each open item's adjustments, by number (only items that have one). `rows` are the open issues
 * in rank order (`scheduled`); `open` is every open issue's number, for the barriers (a barrier outside
 * `rows` but open still holds; by default, `rows`' numbers).
 */
export function adjustments(rows: PlanRow[], edges: WeakEdges, open?: Set<number>): Map<number, Adjustment[]> {
  const isOpen = open ?? new Set(rows.map(r => r.number));
  const byNumber = new Map(rows.map(r => [r.number, r]));
  const out = new Map<number, Adjustment[]>();
  const add = (n: number, a: Adjustment) => { if (a.hours !== 0) { if (!out.has(n)) out.set(n, []); out.get(n)!.push(a); } };

  for (const radius of edges.radii) {
    if (!isOpen.has(radius.barrier)) continue;
    const itself = new Set<number>([radius.barrier]);
    const walk = (n: number) => {
      if (itself.has(n) && n !== radius.barrier) return;
      itself.add(n);
      for (const s of byNumber.get(n)?.subs ?? []) walk(s);
    };
    for (const c of radius.change) walk(c);
    const names = new RegExp(`#(?:${[...radius.change].join("|")})\\b`);
    for (const r of rows) {
      if (r.epic || itself.has(r.number) || r.blockers.includes(radius.barrier) || names.test(r.title)) continue;
      let share = r.labels.includes(`radius:${radius.barrier}`) ? 1 : 0, why = `labelled radius:${radius.barrier}`;
      for (const l of r.labels) {
        const s = radius.areas[l];
        if (s !== undefined && s > share) { share = s; why = `${l} is ${s} in the radius`; }
      }
      if (share > 0) {
        add(r.number, { kind: "radius", hours: round(share * radius.migration_hours),
          why: `in ${radius.name}'s radius while #${radius.barrier} is open (${why}): migration if built now` });
      }
    }
  }

  const ph = edges.lowering.pull_hours;
  for (const r of rows) {
    if (r.epic || !isLowering(r, edges)) continue;
    const level = evalImpact(r);
    add(r.number, { kind: "lowering", hours: -ph[level],
      why: level === "unknown" ? "lowering, eval impact unknown (counted as high until surveyed)" : `lowering, eval impact ${level}` });
  }

  const horizon = edges.payback.horizon_days;
  for (const r of rows) {
    if (r.epic || !r.saves || !r.estimate) continue;
    const days = r.estimate / r.saves, net = r.saves * horizon - r.estimate;
    if (days <= horizon && net > 0) {
      add(r.number, { kind: "payback", hours: -round(net),
        why: `pays back in ${round(days)} days (saves ${r.saves} h/day, estimate ${r.estimate} h): nets ${round(net)} h over ${horizon} days` });
    }
  }

  const rank = new Map(rows.map((r, i) => [r.number, i]));
  for (const c of edges.collisions) {
    const here = c.issues.filter(n => rank.has(n) && !byNumber.get(n)!.epic).sort((a, b) => rank.get(a)! - rank.get(b)!);
    for (const n of here.slice(1)) add(n, { kind: "collision", hours: c.hours, why: `collides with #${here[0]} (${c.why})` });
  }

  for (const c of edges.couplings) {
    const live = c.from.filter(n => isOpen.has(n));
    if (!live.length) continue;
    for (const n of c.to) {
      if (!byNumber.has(n) || byNumber.get(n)!.epic) continue;
      add(n, { kind: "coupling", hours: c.hours, why: `leans on what ${live.map(f => `#${f}`).join(", ")} may change (${c.why}): rework if built first` });
    }
  }

  // Inherited pull, last, from the other kinds' pulls only (so it never feeds itself).
  const pull = (n: number) => round((out.get(n) ?? []).reduce((s, a) => s + (a.hours < 0 ? -a.hours : 0), 0));
  const own = new Map(rows.map(r => [r.number, pull(r.number)]));
  const dependents = new Map<number, number[]>();
  for (const r of rows) {
    if (r.epic) continue;
    for (const b of new Set(r.blockers)) {
      if (b === r.number || !byNumber.has(b) || byNumber.get(b)!.epic) continue;
      if (!dependents.has(b)) dependents.set(b, []);
      dependents.get(b)!.push(r.number);
    }
  }
  for (const r of rows) {
    if (r.epic || !dependents.has(r.number)) continue;
    let best = 0, from = 0;
    const seen = new Set<number>([r.number]);
    const stack = [...dependents.get(r.number)!];
    while (stack.length) {
      const d = stack.pop()!;
      if (seen.has(d)) continue;
      seen.add(d);
      const p = own.get(d)!;
      if (p > best || (p === best && p > 0 && rank.get(d)! < rank.get(from)!)) { best = p; from = d; }
      stack.push(...(dependents.get(d) ?? []));
    }
    const mine = own.get(r.number)!;
    if (best > mine) add(r.number, { kind: "inherited", hours: -round(best - mine), why: `inherited from #${from}: its pull of ${best} h (a blocker's pull is at least its dependents')` });
  }
  return out;
}

/**
 * The planned order of the open tasks (epics left out): feasible by pass 1, ranked by pass 2. `rows` are
 * the open issues in rank order; `adjusted` is `adjustments`' answer; `defaultHours` is an unestimated
 * task's cost (the median actual hours). A blocker cycle is broken at the least key, as `derive` would
 * place it in rank order.
 */
export function plan(rows: PlanRow[], adjusted: Map<number, Adjustment[]>, defaultHours: number): Planned[] {
  const tasks = rows.filter(r => !r.epic);
  const inQueue = new Set(tasks.map(r => r.number));
  let start = 0;
  const items = tasks.map((r, i) => {
    const adj = adjusted.get(r.number) ?? [];
    const item: Planned = { number: r.number, title: r.title, rank: i + 1, first: 0, place: 0, start: round(start),
      key: round(start + adj.reduce((s, a) => s + a.hours, 0)), adjustments: adj, held_by: [] };
    start += r.estimate || defaultHours;
    return { item, blockers: r.blockers.filter(b => inQueue.has(b) && b !== r.number) };
  });
  const before = (key: (p: Planned) => number) => (a: Planned, b: Planned) => key(a) < key(b) || (key(a) === key(b) && a.rank < b.rank);
  /** The places, taking again and again the best item whose blockers are placed (any best, in a cycle). */
  const order = (better: (a: Planned, b: Planned) => boolean): Planned[] => {
    const placed = new Set<number>();
    const out: Planned[] = [];
    while (out.length < items.length) {
      let pick: (typeof items)[number] | null = null, any: (typeof items)[number] | null = null;
      for (const x of items) {
        if (placed.has(x.item.number)) continue;
        if (any === null || better(x.item, any.item)) any = x;
        if (x.blockers.every(b => placed.has(b)) && (pick === null || better(x.item, pick.item))) pick = x;
      }
      const next = pick ?? any!;
      placed.add(next.item.number);
      out.push(next.item);
    }
    return out;
  };
  order(before(p => p.start)).forEach((p, i) => { p.first = i + 1; });
  const better = before(p => p.key);
  const out = order(better);
  out.forEach((p, i) => { p.place = i + 1; });
  // Held: an item whose key would put it before one of its blockers waits for that blocker.
  const byNumber = new Map(items.map(x => [x.item.number, x.item]));
  for (const x of items) x.item.held_by = x.blockers.filter(b => better(x.item, byNumber.get(b)!));
  return out;
}

/** The report's lines, by planned place: each item that carries a weak edge or waits on a blocker, with
 * its place in the rank order, its move from pass 1's order (what pass 2 did), and the reasons. `all`
 * lists every task. */
export function report(planned: Planned[], all = false): string[] {
  const lines: string[] = [];
  for (const p of planned) {
    if (!all && !p.adjustments.length && !p.held_by.length) continue;
    const move = p.place === p.first ? "=" : p.place < p.first ? `↑${p.first - p.place}` : `↓${p.place - p.first}`;
    lines.push(`${String(p.place).padStart(4)}  (rank ${String(p.rank).padStart(4)}, pass 1 ${String(p.first).padStart(4)}, ${move.padStart(4)})`
      + `  #${p.number}  ${p.title.slice(0, 70)}`);
    for (const a of p.adjustments) lines.push(`        ${a.hours > 0 ? "+" : ""}${a.hours} h  ${a.kind}: ${a.why}`);
    if (p.held_by.length) lines.push(`        held after ${p.held_by.map(b => `#${b}`).join(", ")} (pass 1: blocked by)`);
  }
  return lines;
}
