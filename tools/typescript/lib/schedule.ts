/**
 * The schedule project's reads, in TypeScript (#829, the base of #2117 and #2118): the project's
 * fields and iterations (`project`), every issue in it as a row (`items`, `issueRow`), the open ones in
 * schedule order (`scheduled`), and the measured rates (`closedRate`, `actualRates`, `actualDays`).
 * Ported from `tools/python/schedule.py`, whose functions of the same names (in snake case) give the
 * same rows: `schedule.test.ts` checks them on recorded answers, and the port's PR on the live project.
 * The writes (`sync`, `claim`, the plan) stay in schedule.py until it is ported.
 *
 * GitHub is reached through a `Gh` (its `graphql`), which tests replace; `ghCli` is `gh api graphql`.
 */
import { spawnSync } from "node:child_process";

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

/** GitHub's GraphQL, as schedule.py's `graphql` reaches it. */
export interface Gh {
  graphql(query: string, variables: Record<string, string | number>): any;
}

/** `gh api graphql`: an integer variable as `-F`, a string as `-f`; a failure throws. */
export const ghCli: Gh = {
  graphql(query, variables) {
    const args = ["api", "graphql", "-f", `query=${query}`];
    for (const [name, value] of Object.entries(variables)) args.push(typeof value === "number" ? "-F" : "-f", `${name}=${value}`);
    const done = spawnSync("gh", args, { encoding: "utf8", maxBuffer: 1 << 28 });
    if (done.status !== 0) throw new Error(`schedule: gh api graphql failed: ${(done.stderr || done.stdout).trim()}`);
    return JSON.parse(done.stdout).data;
  },
};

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
