/**
 * The schedule project's reads, in TypeScript (#829, the base of #2117 and #2118): the project's
 * fields and iterations (`project`), every issue in it as a row (`items`, `issueRow`), the open ones in
 * schedule order (`scheduled`), and the measured rates (`closedRate`, `actualRates`, `actualDays`); the
 * room and the packing (`capacity`, `mergedSince`, `derive`, `milestoneEnds`); the queue states
 * (`claimState`, `parked`, `floating`); and the pull requests waiting outside the queue (`projectPrs`,
 * `prRow`, `openPrs`, `stacksOf`, `parkedWork`). Ported from `tools/python/schedule.py`, whose functions
 * of the same names (in snake case) give the same rows: `schedule.test.ts` checks them on made-up
 * answers, and the ports' PRs on the live project's recorded answers (#2117, #2118). The writes
 * (`sync`, `claim`, the plan) stay in schedule.py until it is ported.
 *
 * GitHub is reached through a `Gh` (its `graphql`, and `read` for `gh`'s lists), which tests replace;
 * `ghCli` is the `gh` command.
 */
import { spawnSync } from "node:child_process";
import { pyRound } from "./pyrepr.ts";
import { byCodePoint } from "./toolkit.ts";

export const OWNER = "crutcher";
export const REPO = "verne";
export const TITLE = "Verne schedule";
export const RANK = "Rank", ITERATION = "Iteration", KIND = "Kind", STATUS = "Status", AGENT = "Agent", CLAIMABLE_FIELD = "Claimable";
export const ESTIMATE = "Estimate (h)", EST_LAYERS = "Layers", ACTUAL = "Actual (h)", ACTUAL_LAYERS = "Actual layers";
export const NUMBER_FIELDS = [ESTIMATE, EST_LAYERS, ACTUAL, ACTUAL_LAYERS] as const;
export const SAVES = "Saves (h/day)";
/** The work queue's states, each with the Status option names that mean it, lower case, preferred first. */
export const QUEUE: Record<string, readonly string[]> = {
  backlog: ["backlog", "todo"], ready: ["ready"], progress: ["in progress"], review: ["in review"],
  done: ["done"], handoff: ["handoff"], float: ["float"],
};
export const CLAIMABLE = ["any", "maintainer", "local"] as const;
export const RATE_DAYS = 3;
/** Open tasks an iteration when no rate was measured (and the least a measured day gives). */
export const PER_ITERATION = 8;
export const RATE_MIN = PER_ITERATION, RATE_MAX = 400;
/** The ranges of the two budgets a day, agent-hours and layers, with actuals recorded. */
export const HOURS_RANGE: [number, number] = [8, 5000], LAYERS_RANGE: [number, number] = [8, 1000];
/** The estimates' scale, in agent-hours or layers. */
export const SCALE = [0.25, 0.5, 1, 2, 4, 8, 16, 32] as const;
/** The labels that marked claims before the Status options. */
export const CLAIMED = "status:in-progress", IN_REVIEW = "status:ready-for-review";
/** Work by others parked outside the queue (FLOW.md): each a label and a Status option. */
export const HANDOFF = "handoff", FLOAT = "float", MERGEABLE = "mergeable";

/** GitHub's GraphQL, as schedule.py's `graphql` reaches it, and what `gh ARGS` prints (its `gh_read`: the
 * lists GraphQL isn't asked for), for the reads that need it. */
export interface Gh {
  graphql(query: string, variables: Record<string, string | number>): any;
  read?(...args: string[]): string;
}

/** `gh api graphql`: an integer variable as `-F`, a string as `-f`; a failure throws. `read` runs `gh`. */
export const ghCli: Gh = {
  graphql(query, variables) {
    const args = ["api", "graphql", "-f", `query=${query}`];
    for (const [name, value] of Object.entries(variables)) args.push(typeof value === "number" ? "-F" : "-f", `${name}=${value}`);
    const done = spawnSync("gh", args, { encoding: "utf8", maxBuffer: 1 << 28 });
    if (done.status !== 0) throw new Error(`schedule: gh api graphql failed: ${(done.stderr || done.stdout).trim()}`);
    return JSON.parse(done.stdout).data;
  },
  read(...args) {
    const done = spawnSync("gh", args, { encoding: "utf8", maxBuffer: 1 << 30 });
    if (done.status !== 0) throw new Error(`schedule: gh ${args.slice(0, 3).join(" ")} failed: ${(done.stderr || done.stdout).trim()}`);
    return done.stdout;
  },
};

/** `gh.read`, which a `Gh` made for GraphQL alone lacks. */
function ghRead(gh: Gh, ...args: string[]): string {
  if (!gh.read) throw new Error(`schedule: this Gh can't run gh ${args.slice(0, 3).join(" ")}`);
  return gh.read(...args);
}

export interface Iteration { id: string; title: string; start: string; duration: number }
export interface Iterations { duration: number; active: Iteration[]; completed: Iteration[] }

const ITERATIONS = "iterations { id title startDate duration } completedIterations { id title startDate duration }";

/** The Iteration field's configuration: those current or to come (`active`) and those over (`completed`),
 * each by start date. */
export function iterationsOf(config: any): Iterations {
  const each = (its: any[] | undefined): Iteration[] =>
    [...(its ?? [])].sort((a, b) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0))
      .map(i => ({ id: i.id, title: i.title, start: i.startDate, duration: i.duration }));
  return { duration: config.duration || 14, active: each(config.iterations), completed: each(config.completedIterations) };
}

/** The project titled `TITLE`, with its fields by name, or null. */
export function findProject(gh: Gh): { id: string; fields: Record<string, any> } | null {
  const data = gh.graphql(`query($owner: String!, $title: String!) {
      user(login: $owner) { projectsV2(first: 20, query: $title) { nodes {
        id title fields(first: 50) { nodes { ... on ProjectV2FieldCommon { id name }
          ... on ProjectV2SingleSelectField { options { id name } }
          ... on ProjectV2IterationField { configuration { duration ${ITERATIONS} } } } } } } } }`, { owner: OWNER, title: TITLE });
  const found = (data.user.projectsV2.nodes as any[]).filter(p => p.title === TITLE);
  if (found.length === 0) return null;
  const fields: Record<string, any> = {};
  for (const f of found[0].fields.nodes) if (f) fields[f.name] = f;
  return { id: found[0].id, fields };
}

/** The queue state a Status option's name means, case-insensitively; null for another name or none. */
export function queueState(name: string | null | undefined): string | null {
  const n = (name ?? "").trim().toLowerCase();
  for (const [state, names] of Object.entries(QUEUE)) if (names.includes(n)) return state;
  return null;
}

/** The Status field's option ids by queue state, for the states it has an option for. */
export function queueOptions(field: any): Record<string, string> {
  const options = new Map<string, string>();
  for (const o of field?.options ?? []) { const k = o.name.trim().toLowerCase(); if (!options.has(k)) options.set(k, o.id); }
  const out: Record<string, string> = {};
  for (const [state, names] of Object.entries(QUEUE)) {
    const name = names.find(n => options.has(n));
    if (name !== undefined) out[state] = options.get(name)!;
  }
  return out;
}

export interface Project {
  id: string; rank: string; iteration: string | null; iterations: Iterations;
  kind: string | null; kinds: Record<string, string>; status: string | null; statuses: Record<string, string>;
  agent: string | null; claimable: string | null; numbers: Record<string, string>; claimables: Record<string, string>;
  /** Kept by `scheduled`, for `capacity`. */
  closed?: [number, number]; actuals?: { hours: number; median: [number | null, number | null] };
  /** Kept by `capacity`: the layers merged over the last `RATE_DAYS` days (`mergedSince`). */
  merged?: number;
}

/** The project's id, its fields' ids, the Iteration field's iterations, and the Kind, Status (by queue
 * state) and Claimable (by value) options. A project that isn't there throws. */
export function project(gh: Gh): Project {
  const found = findProject(gh);
  if (found === null) throw new Error(`schedule: no project titled '${TITLE}' for ${OWNER}`);
  const f = found.fields;
  const iteration = f[ITERATION], kind = f[KIND], status = f[STATUS], agent = f[AGENT], claimable = f[CLAIMABLE_FIELD];
  const numbers: Record<string, string> = {};
  for (const name of [...NUMBER_FIELDS, SAVES]) if (name in f) numbers[name] = f[name].id;
  const kinds: Record<string, string> = {};
  for (const o of kind?.options ?? []) kinds[o.name] = o.id;
  const claimables: Record<string, string> = {};
  for (const o of claimable?.options ?? []) {
    const k = o.name.trim().toLowerCase();
    if ((CLAIMABLE as readonly string[]).includes(k)) claimables[k] = o.id;
  }
  return {
    id: found.id, rank: f[RANK].id, iteration: iteration?.id ?? null, iterations: iterationsOf(iteration?.configuration ?? {}),
    kind: kind?.id ?? null, kinds, status: status?.id ?? null, statuses: queueOptions(status), agent: agent?.id ?? null,
    claimable: claimable?.id ?? null, numbers, claimables,
  };
}

/** Whether an issue is an epic: its type is Epic, or, with no type set, it is labelled `epic`. */
export function isEpic(issueType: { name?: string } | null | undefined, labels: string[]): boolean {
  if (issueType?.name) return issueType.name === "Epic";
  return labels.includes("epic");
}

/** What `items` asks of a project item (its fields' values) and of its issue. */
export const ITEM_FIELDS = `
  rank: fieldValueByName(name: "${RANK}") { ... on ProjectV2ItemFieldNumberValue { number } }
  iteration: fieldValueByName(name: "${ITERATION}") { ... on ProjectV2ItemFieldIterationValue { title iterationId startDate } }
  kind: fieldValueByName(name: "${KIND}") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
  status: fieldValueByName(name: "${STATUS}") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
  agent: fieldValueByName(name: "${AGENT}") { ... on ProjectV2ItemFieldTextValue { text } }
  claimable: fieldValueByName(name: "${CLAIMABLE_FIELD}") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
  est_h: fieldValueByName(name: "${ESTIMATE}") { ... on ProjectV2ItemFieldNumberValue { number } }
  est_l: fieldValueByName(name: "${EST_LAYERS}") { ... on ProjectV2ItemFieldNumberValue { number } }
  act_h: fieldValueByName(name: "${ACTUAL}") { ... on ProjectV2ItemFieldNumberValue { number } }
  act_l: fieldValueByName(name: "${ACTUAL_LAYERS}") { ... on ProjectV2ItemFieldNumberValue { number } }
  saves: fieldValueByName(name: "${SAVES}") { ... on ProjectV2ItemFieldNumberValue { number } }
`;
export const ISSUE_FIELDS = `id number title state url updatedAt closedAt issueType { name } milestone { title }
  labels(first: 50) { nodes { name } }
  closedByPullRequestsReferences(first: 10, includeClosedPrs: true) { nodes { number state updatedAt } }
  subIssues(first: 50) { nodes { number state } }
  blockedBy(first: 100) { nodes { number state repository { nameWithOwner } } }`;

/** A number field's value, or null unset. (Python's int/float split has no counterpart: a JSON number.) */
export function numberOf(value: { number?: number | null } | null | undefined): number | null {
  const x = value?.number;
  return x === undefined || x === null ? null : x;
}

export interface Row {
  item: string; issue: string | null; number: number; title: string; state: string; url: string;
  rank: number | null; iteration: string | null; iteration_id: string | null; iteration_start: string | null;
  kind: string | null; milestone: string | null; type: string | null; epic: boolean; labels: string[];
  status: string | null; queue: string | null; agent: string | null; claimable: string | null;
  updated: string | null; closed: string | null;
  estimate: number | null; est_layers: number | null; actual_h: number | null; actual_layers: number | null; saves: number | null;
  prs: { number: number; state: string; updated: string | null }[]; subs: number[]; blockers: number[];
  place?: number;
}

const byNumber = (a: number, b: number) => a - b;

/** An issue in the project as a row: `node` is its project item, `issue` its content. The keys and their
 * order are schedule.py's `issue_row`'s. */
export function issueRow(node: any, issue: any): Row {
  const iteration = node.iteration ?? {};
  const labels: string[] = (issue.labels?.nodes ?? []).map((l: any) => l.name);
  const status: string | null = node.status?.name ?? null;
  return {
    item: node.id, issue: issue.id ?? null, number: issue.number, title: issue.title, state: issue.state, url: issue.url,
    rank: numberOf(node.rank), iteration: iteration.title ?? null, iteration_id: iteration.iterationId ?? null,
    iteration_start: iteration.startDate ?? null, kind: node.kind?.name ?? null, milestone: issue.milestone?.title ?? null,
    type: issue.issueType?.name ?? null, epic: isEpic(issue.issueType, labels), labels, status, queue: queueState(status),
    agent: node.agent?.text || null, claimable: (node.claimable?.name ?? "").trim().toLowerCase() || null,
    updated: issue.updatedAt ?? null, closed: issue.closedAt ?? null,
    estimate: numberOf(node.est_h), est_layers: numberOf(node.est_l), actual_h: numberOf(node.act_h),
    actual_layers: numberOf(node.act_l), saves: numberOf(node.saves),
    prs: (issue.closedByPullRequestsReferences?.nodes ?? []).map((p: any) => ({ number: p.number, state: p.state, updated: p.updatedAt ?? null })),
    subs: (issue.subIssues?.nodes ?? []).filter((s: any) => s.state === "OPEN").map((s: any) => s.number).sort(byNumber),
    blockers: (issue.blockedBy?.nodes ?? [])
      .filter((b: any) => b.state === "OPEN" && b.repository.nameWithOwner === `${OWNER}/${REPO}`)
      .map((b: any) => b.number).sort(byNumber),
  };
}

/** Every issue in the project, in its manual order, as rows (drafts and pull requests left out). */
export function items(gh: Gh, proj: Project): Row[] {
  const out: Row[] = [];
  let after: string | null = null;
  for (;;) {
    const data = gh.graphql(`query($id: ID!, $after: String) { node(id: $id) { ... on ProjectV2 {
          items(first: 100, after: $after, orderBy: {field: POSITION, direction: ASC}) {
            pageInfo { hasNextPage endCursor }
            nodes { id ${ITEM_FIELDS} content { ... on Issue { ${ISSUE_FIELDS} } } } } } } }`,
      after === null ? { id: proj.id } : { id: proj.id, after });
    const page = data.node.items;
    for (const node of page.nodes) {
      const issue = node.content ?? {};
      if (!("number" in issue)) continue;  // a draft or a pull request
      out.push(issueRow(node, issue));
    }
    if (!page.pageInfo.hasNextPage) return out;
    after = page.pageInfo.endCursor;
  }
}

const DAY = 86_400_000;
/** An ISO time as milliseconds, or null. */
export const parseTime = (text: string | null | undefined): number | null => (text ? Date.parse(text) : null);

/** How many non-epic rows were closed in the `days` days up to `now`: [that count, the count a day]. */
export function closedRate(rows: Row[], now: number = Date.now(), days = RATE_DAYS): [number, number] {
  const since = now - days * DAY;
  const count = rows.filter(r => { const t = parseTime(r.closed); return !r.epic && t !== null && since <= t && t <= now; }).length;
  return [count, count / days];
}

/** Python's `statistics.median`. */
export function median(values: number[]): number {
  const v = [...values].sort((a, b) => a - b), n = v.length, m = Math.floor(n / 2);
  return n % 2 ? v[m]! : (v[m - 1]! + v[m]!) / 2;
}

/** The agent-hours of the non-epic rows closed on each of the `days` days up to `now`, oldest first: an
 * issue's `Actual (h)`, or `median` where it has none. */
export function actualDays(rows: Row[], med: number | null, now: number = Date.now(), days = RATE_DAYS): number[] {
  const out = new Array<number>(days).fill(0);
  for (const r of rows) {
    if (r.epic || r.state === "OPEN" || !r.closed) continue;
    const back = (now - parseTime(r.closed)!) / DAY;
    if (back >= 0 && back < days) out[days - 1 - Math.floor(back)]! += r.actual_h !== null ? r.actual_h : med || 0;
  }
  return out;
}

/** The recorded actuals: the median hours and layers over the closed non-epic rows that have them, and
 * the agent-hours of those closed in the last `days` days (`actualDays`). */
export function actualRates(rows: Row[], now: number = Date.now(), days = RATE_DAYS): { hours: number; median: [number | null, number | null] } {
  const work = rows.filter(r => !r.epic && r.state !== "OPEN");
  const med = (key: "actual_h" | "actual_layers") => { const v = work.map(r => r[key]).filter((x): x is number => !!x); return v.length ? median(v) : null; };
  const m: [number | null, number | null] = [med("actual_h"), med("actual_layers")];
  return { hours: actualDays(work, m[0], now, days).reduce((a, b) => a + b, 0), median: m };
}

/** The open rows in schedule order, each with its 1-based `place`; the same read's closing rate and
 * actuals are kept in `proj`. `every` is the project's rows, if read already. */
export function scheduled(gh: Gh, proj: Project, every?: Row[], now: number = Date.now()): Row[] {
  const all = every ?? items(gh, proj);
  proj.closed = closedRate(all, now);
  proj.actuals = actualRates(all, now);
  const rows = all.filter(r => r.state === "OPEN");
  rows.forEach((r, i) => { r.place = i + 1; });
  return rows;
}

/** How many pull requests of the repository were merged in the `days` days up to `now` (one `gh` list). */
export function mergedSince(gh: Gh, now: number = Date.now(), days = RATE_DAYS): number {
  const since = now - days * DAY;
  const out: any[] = JSON.parse(ghRead(gh, "pr", "list", "-R", `${OWNER}/${REPO}`, "--state", "merged", "--search",
    `merged:>=${new Date(since).toISOString().slice(0, 10)}`, "--limit", "3000", "--json", "mergedAt") || "[]");
  return out.filter(p => { const t = parseTime(p.mergedAt); return t !== null && since <= t && t <= now; }).length;
}

/** An iteration's room: a number of tasks, or with actuals recorded two budgets, agent-hours and layers,
 * with the median actuals as an unestimated task's cost. */
export type Capacity = number | { budget: number[]; default: (number | null)[] };

/** An iteration's room (schedule.py's `capacity`). `per` if given (open tasks). Else, with actuals
 * recorded (`proj.actuals`, from `scheduled`), two budgets: the hours closed and the layers merged a day
 * over the last `RATE_DAYS` days, clamped to `HOURS_RANGE` and `LAYERS_RANGE`, times the iteration's
 * days (`duration`, by default the Iteration field's). Else the closing rate a day (`proj.closed`),
 * rounded and clamped to [`RATE_MIN`, `RATE_MAX`], times the days; `PER_ITERATION` if nothing was
 * measured. The layers merged are read once (`mergedSince`) and kept in `proj.merged`. */
export function capacity(gh: Gh, proj: Project, per?: number | null, duration?: number | null, now: number = Date.now()): Capacity {
  if (per) return per;
  const days = duration || proj.iterations.duration;
  const clamp = (x: number, r: readonly [number, number]) => Math.min(r[1], Math.max(r[0], pyRound(x)));
  const measured = proj.actuals;
  if (measured && measured.hours && measured.median.every(m => m)) {
    if (proj.merged === undefined) proj.merged = mergedSince(gh, now);
    return { budget: [clamp(measured.hours / RATE_DAYS, HOURS_RANGE) * days, clamp(proj.merged / RATE_DAYS, LAYERS_RANGE) * days],
      default: [...measured.median] };
  }
  if (!proj.closed) return PER_ITERATION;
  return clamp(proj.closed[1], [RATE_MIN, RATE_MAX]) * days;
}

/** What `derive` reads of an open issue. */
export interface DeriveRow {
  number: number; milestone: string | null; epic: boolean; blockers: number[];
  estimate?: number | null; est_layers?: number | null;
}

/**
 * Each open issue's iteration, from the schedule order: number to index, 0 for the current iteration
 * (schedule.py's `derive`). Tasks are walked in order: each takes the earliest iteration with room that
 * is later than those of its blockers placed so far. `per` is the room (`capacity`): a number of tasks,
 * or two budgets, where a task costs its `estimate` and `est_layers` (the default where unset) and an
 * iteration has room while neither budget would be passed; an empty iteration takes any one task. A
 * blocker outside `rows`, or not placed yet, is ignored. An epic takes no room: it goes in the iteration
 * of its milestone's last task, or a blocker's outside the milestone if that is later, or, with no task
 * there, the first one after its blockers.
 */
export function derive(rows: DeriveRow[], per: Capacity = PER_ITERATION): Map<number, number> {
  const inside = new Map(rows.map(r => [r.number, r]));
  const tasks = new Map<string, number[]>();
  for (const r of rows) {
    if (!r.epic && r.milestone) { if (!tasks.has(r.milestone)) tasks.set(r.milestone, []); tasks.get(r.milestone)!.push(r.number); }
  }
  const place = new Map<number, number>();
  const load = new Map<number, number[]>();

  const epicPlace = (r: DeriveRow, seen: Set<number>): number | null => {
    const mine = r.milestone ? tasks.get(r.milestone) : undefined;
    if (mine && mine.length) {
      const placed = mine.filter(t => place.has(t)).map(t => place.get(t)!);
      if (!placed.length) return null;
      let at = Math.max(...placed);
      for (const b of r.blockers) {
        if (!inside.has(b) || seen.has(b) || mine.includes(b)) continue;
        const bp = inside.get(b)!.epic ? epicPlace(inside.get(b)!, new Set([...seen, b])) : (place.get(b) ?? null);
        if (bp !== null) at = Math.max(at, bp);
      }
      return at;
    }
    return after(r, seen);
  };
  const after = (r: DeriveRow, seen: Set<number>): number => {
    let low = 0;
    for (const b of r.blockers) {
      if (!inside.has(b) || seen.has(b)) continue;
      const at = inside.get(b)!.epic ? epicPlace(inside.get(b)!, new Set([...seen, b])) : (place.get(b) ?? null);
      if (at !== null) low = Math.max(low, at + 1);
    }
    return low;
  };

  let budget: number[], cost: (r: DeriveRow) => number[];
  if (typeof per === "number") [budget, cost] = [[per], () => [1]];
  else {
    budget = per.budget;
    cost = r => [r.estimate || per.default[0]!, r.est_layers || per.default[1]!];
  }
  for (const r of rows) {
    if (r.epic) continue;
    let at = after(r, new Set([r.number]));
    const c = cost(r);
    while (load.has(at) && load.get(at)!.some((l, i) => l + c[i]! > budget[i]!)) at += 1;
    place.set(r.number, at);
    const was = load.get(at) ?? c.map(() => 0);
    load.set(at, was.map((l, i) => l + c[i]!));
  }
  for (const r of rows) if (r.epic) place.set(r.number, epicPlace(r, new Set([r.number])) || 0);
  return place;
}

/** Python's order on tuples of strings. */
const byTuple = (a: readonly string[], b: readonly string[]): number => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) { const d = byCodePoint(a[i]!, b[i]!); if (d) return d; }
  return a.length - b.length;
};

/** Each milestone's last iteration over its open issues: milestone to `at(row)`, a row's (start, title),
 * or null when it has none; the greatest, as Python orders tuples. */
export function milestoneEnds<R extends { milestone: string | null }>(rows: R[], at: (r: R) => [string, string] | null): Map<string, [string, string]> {
  const out = new Map<string, [string, string]>();
  for (const r of rows) {
    const here = at(r);
    if (!r.milestone || !here) continue;
    const was = out.get(r.milestone) ?? here;
    out.set(r.milestone, byTuple(here, was) > 0 ? here : was);
  }
  return out;
}

/** "review", "progress" or null: whether an issue is claimed, by its Status (`queue`) or by the older labels. */
export function claimState(row: { queue?: string | null; labels?: string[] | null }): string | null {
  const labels = row.labels ?? [];
  if (row.queue === "review" || labels.includes(IN_REVIEW)) return "review";
  if (row.queue === "progress" || labels.includes(CLAIMED)) return "progress";
  return null;
}

/** "handoff", "float" or null: whether an item waits outside the queue. Its Status says so; or, with no
 * Status at all, its `handoff` label (which wins) or `float` label. */
export function parked(row: { queue?: string | null; labels?: string[] | null }): string | null {
  const queue = row.queue ?? null, labels = row.labels ?? [];
  if (queue === "handoff" || queue === "float") return queue;
  if (queue === null) {
    if (labels.includes(HANDOFF)) return "handoff";
    if (labels.includes(FLOAT)) return "float";
  }
  return null;
}

/** Whether an item is in Float: its Status, or its `float` label without `handoff`. */
export function floating(row: { queue?: string | null; labels?: string[] | null }): boolean {
  const labels = row.labels ?? [];
  return row.queue === "float" || (labels.includes(FLOAT) && !labels.includes(HANDOFF) && row.queue !== "handoff");
}

/** Today's date where this runs (the maintainer's day, not UTC's), `YYYY-MM-DD`. */
export function localToday(now: number = Date.now()): string {
  const d = new Date(now), pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A pull request as a row (schedule.py's `pr_row`), from GraphQL's fields or `gh pr list --json`'s. */
export interface PrRow {
  item: string | null; issue: string | null; number: number; title: string; state: string; url: string; pr: true;
  status: string | null; queue: string | null; agent: string | null; labels: string[]; author: string | null;
  base: string | null; head: string | null; mergeable: string | null; created: string | null; updated: string | null;
  head_at: string | null; blockers: number[]; type: null; epic: false; kind: null; milestone: null; rank: null; prs: never[];
  parked?: string | null;
}

export function prRow(pr: any, item: string | null = null, status: string | null = null, agent: string | null = null, headAt: string | null = null): PrRow {
  const labels: string[] = (pr.labels && !Array.isArray(pr.labels) && typeof pr.labels === "object" ? pr.labels.nodes ?? [] : pr.labels || [])
    .map((l: any) => l.name);
  return {
    item, issue: pr.id ?? null, number: pr.number, title: pr.title, state: pr.state, url: pr.url, pr: true, status,
    queue: queueState(status), agent, labels, author: pr.author?.login ?? null, base: pr.baseRefName ?? null,
    head: pr.headRefName ?? null, mergeable: pr.mergeable ?? null, created: pr.createdAt ?? null, updated: pr.updatedAt ?? null,
    head_at: headAt, blockers: [], type: null, epic: false, kind: null, milestone: null, rank: null, prs: [],
  };
}

/** Every pull request in the project, in its manual order, as `prRow`s with their item, Status, Agent
 * and `head_at`, when their head commit was made. */
export function projectPrs(gh: Gh, proj: { id: string }): PrRow[] {
  const out: PrRow[] = [];
  let after: string | null = null;
  for (;;) {
    const data = gh.graphql(`query($id: ID!, $after: String) { node(id: $id) { ... on ProjectV2 {
          items(first: 100, after: $after, orderBy: {field: POSITION, direction: ASC}) {
            pageInfo { hasNextPage endCursor }
            nodes { id
              status: fieldValueByName(name: "${STATUS}") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
              agent: fieldValueByName(name: "${AGENT}") { ... on ProjectV2ItemFieldTextValue { text } }
              content { ... on PullRequest { id number title state url createdAt updatedAt mergeable
                baseRefName headRefName author { login } labels(first: 30) { nodes { name } }
                commits(last: 1) { nodes { commit { committedDate } } } } } } } } } }`,
      after === null ? { id: proj.id } : { id: proj.id, after });
    const page = data.node.items;
    for (const node of page.nodes) {
      const pr = node.content ?? {};
      if (!("baseRefName" in pr)) continue;  // an issue or a draft
      const heads: any[] = pr.commits?.nodes || [{}];
      out.push(prRow(pr, node.id, node.status?.name ?? null, node.agent?.text || null, heads.at(-1)?.commit?.committedDate ?? null));
    }
    if (!page.pageInfo.hasNextPage) return out;
    after = page.pageInfo.endCursor;
  }
}

/** The repository's open pull requests, as `prRow`s outside the project (no item or Status). */
export function openPrs(gh: Gh): PrRow[] {
  const out = ghRead(gh, "pr", "list", "-R", `${OWNER}/${REPO}`, "--state", "open", "--limit", "1000", "--json",
    "id,number,title,state,url,createdAt,updatedAt,mergeable,baseRefName,headRefName,author,labels");
  return (JSON.parse(out) as any[]).map(p => prRow(p));
}

export interface Stack<P> { base: string | null | undefined; main: boolean; prs: P[] }

/** The stacks of pull requests that hold one of `wanted`, each with the branch its bottom PR is based
 * on, whether that is main, and its PRs bottom up. A PR sits on the open PR whose head branch is its
 * base, followed through PRs outside `wanted` too. Stacks come in the order of their bottom PRs' numbers. */
export function stacksOf<P extends { number: number; base?: string | null; head?: string | null }>(prs: P[], wanted: Set<number>): Stack<P>[] {
  const byHead = new Map<string, P>();
  for (const p of prs) if (p.head) byHead.set(p.head, p);
  const below = (p: P): P | null => { const q = p.base === undefined || p.base === null ? undefined : byHead.get(p.base); return q !== undefined && q !== p ? q : null; };
  const bottom = (p: P): P => {
    const seen = new Set([p.number]);
    for (let q = below(p); q !== null && !seen.has(q.number); q = below(p)) { seen.add(q.number); p = q; }
    return p;
  };
  const groups = new Map<number, P[]>();
  for (const p of prs) { const n = bottom(p).number; if (!groups.has(n)) groups.set(n, []); groups.get(n)!.push(p); }
  const out: Stack<P>[] = [];
  for (const root of [...groups.keys()].sort((a, b) => a - b)) {
    const members = groups.get(root)!;
    if (!members.some(p => wanted.has(p.number))) continue;
    const depth = new Map<number, number>();
    const level = (p: P, seen: number[] = []): number => {
      if (!depth.has(p.number)) {
        const q = below(p);
        depth.set(p.number, q === null || seen.includes(q.number) ? 0 : level(q, [...seen, p.number]) + 1);
      }
      return depth.get(p.number)!;
    };
    members.sort((a, b) => level(a) - level(b) || a.number - b.number);
    const base = members[0]!.base;
    out.push({ base, main: base === "main", prs: members });
  }
  return out;
}

/** The work waiting outside the queue: each open issue or PR in Handoff or Float (`parked`, or
 * `floating`), with `parked` set, and the stacks those PRs are in (`stacksOf`). `issues` and `prs` are the
 * project's (`items`, `projectPrs`); `everyOpenPr` the repository's open PRs (`openPrs`). */
export function parkedWork<I extends { state: string; queue?: string | null; labels?: string[] | null }>(issues: I[], prs: PrRow[], everyOpenPr: PrRow[]) {
  const inProject = new Map(prs.map(p => [p.number, p]));
  const mark = <T extends { queue?: string | null; labels?: string[] | null; parked?: string | null }>(r: T): T => {
    r.parked = parked(r) ?? (floating(r) ? "float" : null);
    return r;
  };
  const merged: PrRow[] = everyOpenPr.map(p => {
    const q: any = { ...(inProject.get(p.number) ?? p) };
    for (const k of ["base", "head", "mergeable", "created", "author"] as const) q[k] = q[k] || p[k];
    return mark(q as PrRow);
  });
  const waiting = merged.filter(p => p.parked);
  return {
    issues: issues.map(r => mark({ ...r } as I & { parked?: string | null })).filter(r => r.state === "OPEN" && r.parked),
    prs: waiting, stacks: stacksOf(merged, new Set(waiting.map(p => p.number))),
  };
}
