// Tests of tools/typescript/lib/schedule.ts (#829): the schedule project's reads, ported from
// tools/python/schedule.py, on made-up GraphQL answers: the rows and rates (#2118), and the room, the
// packing, the queue states and the parked work (#2117, from schedule_test.py's cases). The ports' PRs
// compare them with schedule.py's on the live project's recorded answers.
import { expect, test } from "bun:test";
import {
  actualDays, actualRates, capacity, claimState, closedRate, derive, type DeriveRow, floating, type Gh, isEpic, issueRow, items, iterationsOf,
  localToday, median, mergedSince, milestoneEnds, openPrs, PER_ITERATION, parked, parkedWork, prRow, project, projectPrs, queueOptions,
  queueState, RATE_MAX, RATE_MIN, type Row, scheduled, stacksOf,
} from "../lib/schedule.ts";

const it = (id: string, title: string, startDate: string, duration = 1) => ({ id, title, startDate, duration });

/** A `Gh` answering each query in turn from `answers`, and keeping the variables it was asked with. */
function replay(answers: any[]): Gh & { asked: Record<string, string | number>[] } {
  const asked: Record<string, string | number>[] = [];
  return { asked, graphql: (_q, v) => { asked.push(v); const a = answers.shift(); if (a === undefined) throw new Error("no answer left"); return a; } };
}

const projectAnswer = (title = "Verne schedule") => ({ user: { projectsV2: { nodes: [
  { id: "P_other", title: "Verne schedule (old)", fields: { nodes: [] } },
  { id: "P_1", title, fields: { nodes: [
    { id: "F_rank", name: "Rank" },
    { id: "F_it", name: "Iteration", configuration: { duration: 1, iterations: [it("i3", "Day 3", "2026-12-30"), it("i2", "Day 2", "2026-12-29")], completedIterations: [it("i1", "Day 1", "2026-12-28")] } },
    { id: "F_kind", name: "Kind", options: [{ id: "k1", name: "Feature" }, { id: "k2", name: "Meta" }] },
    { id: "F_status", name: "Status", options: [{ id: "s1", name: "Todo" }, { id: "s2", name: "Ready" }, { id: "s3", name: " In Progress " }, { id: "s4", name: "Done" }, { id: "s5", name: "Backlog" }] },
    { id: "F_agent", name: "Agent" },
    { id: "F_claim", name: "Claimable", options: [{ id: "c1", name: "Any" }, { id: "c2", name: "local" }, { id: "c3", name: "nobody" }] },
    { id: "F_est", name: "Estimate (h)" }, { id: "F_saves", name: "Saves (h/day)" },
    {},
  ] } },
] } } });

test("the iterations, by start date; a configuration with no duration has 14 days", () => {
  expect(iterationsOf({ iterations: [it("b", "B", "2026-12-29", 2), it("a", "A", "2026-12-28", 2)] })).toEqual({
    duration: 14, completed: [],
    active: [{ id: "a", title: "A", start: "2026-12-28", duration: 2 }, { id: "b", title: "B", start: "2026-12-29", duration: 2 }],
  });
});

test("Status names to queue states, and the options a field has for them (the preferred name first)", () => {
  expect(queueState(" In Progress ")).toBe("progress");
  expect(queueState("Todo")).toBe("backlog");
  expect(queueState("Shipped")).toBeNull();
  expect(queueState(null)).toBeNull();
  expect(queueOptions({ options: [{ id: "t", name: "Todo" }, { id: "b", name: "Backlog" }, { id: "f", name: "Float" }] })).toEqual({ backlog: "b", float: "f" });
  expect(queueOptions(undefined)).toEqual({});
});

test("the project: its fields' ids, iterations, and options by kind, queue state and claimable value", () => {
  const p = project(replay([projectAnswer()]));
  expect(p).toEqual({
    id: "P_1", rank: "F_rank", iteration: "F_it",
    iterations: { duration: 1, active: [{ id: "i2", title: "Day 2", start: "2026-12-29", duration: 1 }, { id: "i3", title: "Day 3", start: "2026-12-30", duration: 1 }], completed: [{ id: "i1", title: "Day 1", start: "2026-12-28", duration: 1 }] },
    kind: "F_kind", kinds: { Feature: "k1", Meta: "k2" }, status: "F_status",
    statuses: { backlog: "s5", ready: "s2", progress: "s3", done: "s4" }, agent: "F_agent", claimable: "F_claim",
    numbers: { "Estimate (h)": "F_est", "Saves (h/day)": "F_saves" }, claimables: { any: "c1", local: "c2" },
  });
  expect(() => project(replay([projectAnswer("Another")]))).toThrow("no project titled 'Verne schedule' for crutcher");
});

const issue = (number: number, extra: any = {}) => ({
  id: `I_${number}`, number, title: `issue ${number}`, state: "OPEN", url: `u/${number}`, updatedAt: "2026-12-28T00:00:00Z", closedAt: null,
  issueType: null, milestone: null, labels: { nodes: [] }, closedByPullRequestsReferences: { nodes: [] }, subIssues: { nodes: [] }, blockedBy: { nodes: [] },
  ...extra,
});

test("an item's row: epic by type or label, open blockers of this repository, open sub-issues sorted", () => {
  const row = issueRow(
    { id: "PVTI_1", rank: { number: 3 }, iteration: { title: "Day 2", iterationId: "i2", startDate: "2026-12-29" }, status: { name: "Ready" },
      agent: { text: "" }, claimable: { name: " Local " }, est_h: { number: 0.5 }, est_l: null, act_h: {}, saves: { number: 2 } },
    issue(7, {
      issueType: { name: "Task" }, milestone: { title: "T6 TypeScript tooling" }, labels: { nodes: [{ name: "epic" }, { name: "tools" }] },
      closedByPullRequestsReferences: { nodes: [{ number: 9, state: "MERGED", updatedAt: "t" }, { number: 10, state: "OPEN" }] },
      subIssues: { nodes: [{ number: 5, state: "OPEN" }, { number: 2, state: "OPEN" }, { number: 3, state: "CLOSED" }] },
      blockedBy: { nodes: [
        { number: 8, state: "OPEN", repository: { nameWithOwner: "crutcher/verne" } }, { number: 4, state: "OPEN", repository: { nameWithOwner: "crutcher/verne" } },
        { number: 1, state: "CLOSED", repository: { nameWithOwner: "crutcher/verne" } }, { number: 6, state: "OPEN", repository: { nameWithOwner: "crutcher/rattle" } },
      ] },
    }));
  expect(row).toEqual({
    item: "PVTI_1", issue: "I_7", number: 7, title: "issue 7", state: "OPEN", url: "u/7", rank: 3, iteration: "Day 2", iteration_id: "i2",
    iteration_start: "2026-12-29", kind: null, milestone: "T6 TypeScript tooling", type: "Task", epic: false, labels: ["epic", "tools"],
    status: "Ready", queue: "ready", agent: null, claimable: "local", updated: "2026-12-28T00:00:00Z", closed: null,
    estimate: 0.5, est_layers: null, actual_h: null, actual_layers: null, saves: 2,
    prs: [{ number: 9, state: "MERGED", updated: "t" }, { number: 10, state: "OPEN", updated: null }], subs: [2, 5], blockers: [4, 8],
  });
  expect(isEpic(null, ["epic"])).toBe(true);
  expect(isEpic({ name: "Epic" }, [])).toBe(true);
  expect(isEpic({ name: "" }, ["epic"])).toBe(true);
});

test("items reads every page in order, past drafts and pull requests", () => {
  const gh = replay([
    { node: { items: { pageInfo: { hasNextPage: true, endCursor: "c1" }, nodes: [{ id: "a", content: issue(1) }, { id: "d", content: {} }, { id: "e", content: null }] } } },
    { node: { items: { pageInfo: { hasNextPage: false, endCursor: "c2" }, nodes: [{ id: "b", content: issue(2, { state: "CLOSED" }) }] } } },
  ]);
  const rows = items(gh, { id: "P_1" } as any);
  expect(rows.map(r => [r.item, r.number, r.state])).toEqual([["a", 1, "OPEN"], ["b", 2, "CLOSED"]]);
  expect(gh.asked).toEqual([{ id: "P_1" }, { id: "P_1", after: "c1" }]);
});

const NOW = Date.parse("2026-12-28T12:00:00Z");
const closedRow = (closed: string | null, actual_h: number | null, extra: Partial<Row> = {}) =>
  ({ ...issueRow({ id: "x" }, issue(1, { state: closed ? "CLOSED" : "OPEN", closedAt: closed })), actual_h, ...extra });

test("the closing rate, the actuals by day, and their medians (Python's statistics.median)", () => {
  const rows = [
    closedRow("2026-12-28T11:00:00Z", 2, { actual_layers: 1 }), closedRow("2026-12-27T13:00:00Z", null),
    closedRow("2026-12-26T12:00:00Z", 4, { actual_layers: 3 }), closedRow("2026-12-25T11:59:00Z", 8),
    closedRow("2026-12-28T10:00:00Z", 16, { epic: true }), closedRow(null, 32),
  ];
  expect(closedRate(rows, NOW)).toEqual([3, 1]);
  expect(median([4, 1, 3])).toBe(3);
  expect(median([1, 3])).toBe(2);
  // The medians: hours over 2, 4 and 8 (the epic and the open row left out); layers over 1 and 3.
  expect(actualDays(rows, 4, NOW)).toEqual([4, 0, 2 + 4]);
  expect(actualRates(rows, NOW)).toEqual({ hours: 10, median: [4, 2] });
});

test("scheduled: the open rows in order, with their places; the rates kept in the project", () => {
  const p = { id: "P_1" } as any;
  const rows = [closedRow(null, null, { number: 5 }), closedRow("2026-12-28T11:00:00Z", 1, { number: 6 }), closedRow(null, null, { number: 7 })];
  const open = scheduled(replay([]), p, rows, NOW);
  expect(open.map(r => [r.number, r.place])).toEqual([[5, 1], [7, 2]]);
  expect(p.closed).toEqual([1, 1 / 3]);
  expect(p.actuals).toEqual({ hours: 1, median: [1, null] });
});

// ---- The room and the packing (schedule_test.py's derive and capacity cases)

const task = (number: number, more: Partial<DeriveRow> = {}): DeriveRow => ({ number, milestone: null, epic: false, blockers: [], estimate: null, est_layers: null, ...more });
const places = (m: Map<number, number>) => Object.fromEntries(m);

test("derive: tasks fill each iteration up to its room, in order, after their blockers", () => {
  expect(places(derive([1, 2, 3, 4, 5, 6, 7].map(n => task(n)), 3))).toEqual({ 1: 0, 2: 0, 3: 0, 4: 1, 5: 1, 6: 1, 7: 2 });
  expect(places(derive([task(1), task(2, { blockers: [1] }), task(3, { blockers: [2] }), task(4)], 8))).toEqual({ 1: 0, 2: 1, 3: 2, 4: 0 });
  // A full iteration pushes it further.
  const full = derive([task(1), task(5), task(6), task(2, { blockers: [1] })], 2);
  expect([full.get(2), full.get(6)]).toEqual([1, 1]);
  // A blocker outside the rows is ignored; one later in the order isn't placed yet, so the issue lands first.
  expect(places(derive([task(2, { blockers: [1, 99] })], 8))).toEqual({ 2: 0 });
  expect(places(derive([task(2, { blockers: [1] }), task(3), task(1)], 2))).toEqual({ 2: 0, 3: 0, 1: 1 });
});

test("derive: an epic follows its milestone's last task, or a later blocker outside it, and takes no room", () => {
  const m = { milestone: "M1" }, n = { milestone: "M2" };
  const rows = [task(10, { milestone: "M1", epic: true, blockers: [1, 2, 3] }), task(1, m), task(2, m), task(4, n), task(3, m),
    task(20, { milestone: "M2", epic: true, blockers: [10] }), task(30, { milestone: "M3", epic: true, blockers: [3] }),
    task(40, { epic: true, blockers: [30] }), task(50, { milestone: "M5", epic: true })];
  expect(places(derive(rows, 2))).toEqual({ 1: 0, 2: 0, 4: 1, 3: 1, 10: 1, 20: 1, 30: 2, 40: 3, 50: 0 });
  expect(places(derive([task(1, m), task(10, { ...m, epic: true }), task(2, { milestone: "M2", blockers: [10] })], 8))).toEqual({ 1: 0, 10: 0, 2: 1 });
  // #1341: M1's last task is in iteration 0, but the epic's blocker #5, of M2, is in iteration 1.
  expect(places(derive([task(1, m), task(4, n), task(5, n), task(10, { ...m, epic: true, blockers: [1, 5] })], 2))).toEqual({ 1: 0, 4: 0, 5: 1, 10: 1 });
});

test("derive with two budgets packs by estimate, an unestimated task at the medians", () => {
  const cap = { budget: [20, 10], default: [10, 2] };
  const t = (n: number, h: number | null = null, l: number | null = null) => task(n, { estimate: h, est_layers: l });
  const rows = [t(1, 8, 1), t(2, 8, 1), t(3, 4, 1), t(4, 2, 1), t(5, 1, 1), t(6, 1, 1), t(7, 1, 1), t(8, 1, 1), t(9, 1, 6), t(10)];
  expect(places(derive(rows, cap))).toEqual({ 1: 0, 2: 0, 3: 0, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1, 9: 2, 10: 1 });
  // A task over both budgets still lands, alone, in the first empty iteration.
  expect(places(derive([t(1, 32, 1), t(2, 32, 20)], cap))).toEqual({ 1: 0, 2: 1 });
});

const ago = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString().replace(/\.\d+Z$/, "Z");

test("capacity is the closing rate, rounded and clamped, times the iteration's days", () => {
  const rows = [
    ...Array.from({ length: 60 }, (_, k) => closedRow(ago(k + 1), null, { number: k + 1 })),
    closedRow(ago(1), null, { number: 100, epic: true }), closedRow(ago(24 * 4), null, { number: 101 }), closedRow(null, null, { number: 102 }),
  ];
  const p = { id: "P", iterations: { duration: 14, active: [], completed: [] } } as any;
  scheduled(replay([]), p, rows, NOW);
  expect(p.closed).toEqual([60, 20]);
  const gh = replay([]);
  expect(capacity(gh, p, null, 1, NOW)).toBe(20);
  expect(capacity(gh, p, null, null, NOW)).toBe(20 * 14);
  expect(capacity(gh, p, 3)).toBe(3);
  const days1 = { iterations: { duration: 1 } };
  expect(capacity(gh, { ...days1, closed: [0, 0] } as any)).toBe(RATE_MIN);
  expect(capacity(gh, { ...days1, closed: [9000, 3000] } as any)).toBe(RATE_MAX);
  expect(capacity(gh, { iterations: { duration: 14 } } as any)).toBe(PER_ITERATION);
});

test("with actuals the room is two budgets, hours closed and layers merged a day, and the medians", () => {
  const recent = ago(5);
  const rows = Array.from({ length: 6 }, (_, k) => closedRow(recent, 10, { number: 100 + k, actual_layers: 2 }));
  rows[0]!.actual_h = 0;  // a recorded zero stays zero
  rows[1]!.actual_h = 20;
  rows.push(closedRow(recent, null, { number: 106 }), closedRow(recent, null, { number: 107 }), closedRow(null, null, { number: 1 }));
  const asked: string[][] = [];
  const merged = Array.from({ length: 30 }, (_, k) => ({ mergedAt: ago(k + 1) })).concat([{ mergedAt: ago(24 * 5) }]);
  const gh: Gh = { graphql: () => { throw new Error("no GraphQL"); }, read: (...args) => { asked.push(args); return JSON.stringify(merged); } };
  const p = { id: "P", iterations: { duration: 1 } } as any;
  scheduled(gh, p, rows, NOW);
  // 0 + 20 + 4 * 10 + 2 * 10 = 80 hours, rounded to 27 a day; 30 layers in 3 days, 10 a day.
  expect(capacity(gh, p, null, 1, NOW)).toEqual({ budget: [27, 10], default: [10, 2] });
  expect(p.merged).toBe(30);
  capacity(gh, p, null, 1, NOW);
  expect(asked).toEqual([["pr", "list", "-R", "crutcher/verne", "--state", "merged", "--search", "merged:>=2026-12-25", "--limit", "3000", "--json", "mergedAt"]]);
  expect(mergedSince({ graphql: () => null, read: () => "" }, NOW)).toBe(0);
  expect(() => mergedSince(replay([]), NOW)).toThrow("can't run gh pr list");
});

test("each milestone's last iteration, as Python orders (start, title) pairs", () => {
  const rows = [{ milestone: "M1", at: ["2026-12-28", "Day 9"] }, { milestone: "M1", at: ["2026-12-30", "Day 2"] }, { milestone: "M1", at: ["2026-12-29", "Day 3"] },
    { milestone: "M2", at: null }, { milestone: null, at: ["2027-01-01", "Day 5"] }] as { milestone: string | null; at: [string, string] | null }[];
  expect([...milestoneEnds(rows, r => r.at)]).toEqual([["M1", ["2026-12-30", "Day 2"]]]);
});

// ---- Queue states and the parked work

test("claimed by Status or the older labels; parked and floating", () => {
  expect(claimState({ queue: "review", labels: [] })).toBe("review");
  expect(claimState({ queue: "progress", labels: ["status:ready-for-review"] })).toBe("review");
  expect(claimState({ queue: null, labels: ["status:in-progress"] })).toBe("progress");
  expect(claimState({ queue: "ready" })).toBeNull();
  expect(parked({ queue: "handoff", labels: [] })).toBe("handoff");
  expect(parked({ queue: "float", labels: [] })).toBe("float");
  expect(parked({ queue: null, labels: ["float", "handoff"] })).toBe("handoff");
  expect(parked({ queue: null, labels: ["float"] })).toBe("float");
  expect(parked({ queue: "backlog", labels: ["handoff"] })).toBeNull();  // triaged to Backlog
  expect(parked({ queue: "ready", labels: ["handoff"] })).toBeNull();  // triaged
  expect(floating({ queue: "progress", labels: ["float"] })).toBe(true);  // claimed, still Float
  expect(floating({ queue: "progress", labels: ["float", "handoff"] })).toBe(false);
});

const pr = (number: number, base: string, head: string, more: Record<string, unknown> = {}) =>
  ({ number, title: `PR ${number}`, url: `p/${number}`, state: "OPEN", base, head, author: "napes", labels: [] as string[], queue: null as string | null, ...more });

test("stacks follow base branches to main, in the order of their bottom PRs; a cycle doesn't loop", () => {
  const prs = [pr(3, "b", "c"), pr(1, "main", "a"), pr(2, "a", "b"), pr(9, "rfc/base", "rfc/9"), pr(7, "main", "z")];
  expect(stacksOf(prs, new Set([2, 9])).map(s => [s.base, s.main, s.prs.map(p => p.number)])).toEqual([["main", true, [1, 2, 3]], ["rfc/base", false, [9]]]);
  expect(stacksOf([pr(4, "q", "p"), pr(5, "p", "q")], new Set([4])).length).toBe(1);
});

test("pull requests as rows: from GraphQL, from gh pr list, and the project's pages", () => {
  const graph = { id: "PR_1", number: 5, title: "t", state: "OPEN", url: "u", createdAt: "c", updatedAt: "d", mergeable: "MERGEABLE",
    baseRefName: "main", headRefName: "h", author: { login: "napes" }, labels: { nodes: [{ name: "float" }] } };
  expect(prRow(graph, "I5", "Float", "a1", "t0")).toEqual({
    item: "I5", issue: "PR_1", number: 5, title: "t", state: "OPEN", url: "u", pr: true, status: "Float", queue: "float", agent: "a1",
    labels: ["float"], author: "napes", base: "main", head: "h", mergeable: "MERGEABLE", created: "c", updated: "d", head_at: "t0",
    blockers: [], type: null, epic: false, kind: null, milestone: null, rank: null, prs: [],
  });
  expect(prRow({ ...graph, labels: [{ name: "handoff" }], author: null }).labels).toEqual(["handoff"]);
  const gh = replay([
    { node: { items: { pageInfo: { hasNextPage: true, endCursor: "c1" }, nodes: [{ id: "a", content: issue(1) },
      { id: "b", status: { name: "Handoff" }, agent: { text: "" }, content: { ...graph, commits: { nodes: [{ commit: { committedDate: "t1" } }] } } }] } } },
    { node: { items: { pageInfo: { hasNextPage: false }, nodes: [{ id: "c", content: { ...graph, number: 6, commits: null } }] } } },
  ]);
  const rows = projectPrs(gh, { id: "P_1" });
  expect(rows.map(r => [r.item, r.number, r.queue, r.agent, r.head_at])).toEqual([["b", 5, "handoff", null, "t1"], ["c", 6, null, null, null]]);
  expect(gh.asked).toEqual([{ id: "P_1" }, { id: "P_1", after: "c1" }]);
  const listed = openPrs({ graphql: () => null, read: () => JSON.stringify([{ ...graph, labels: [{ name: "x" }] }]) });
  expect(listed.map(r => [r.item, r.status, r.labels])).toEqual([[null, null, ["x"]]]);
});

test("parked work merges the project's pull requests with the repository's", () => {
  const project = [prRow({ number: 2, title: "PR 2", state: "OPEN", url: "p/2", baseRefName: "a", headRefName: "b" }, "I2", "Float")];
  const every = [prRow({ number: 1, title: "PR 1", state: "OPEN", url: "p/1", baseRefName: "main", headRefName: "a", labels: [{ name: "handoff" }], author: { login: "napes" } }),
    prRow({ number: 2, title: "PR 2", state: "OPEN", url: "p/2", baseRefName: "a", headRefName: "b", author: { login: "napes" } }),
    prRow({ number: 8, title: "PR 8", state: "OPEN", url: "p/8", baseRefName: "main", headRefName: "k" })];
  const issues = [{ number: 5, state: "OPEN", queue: "handoff", labels: [] }, { number: 6, state: "OPEN", queue: "ready", labels: [] }];
  const work = parkedWork(issues, project, every);
  expect(work.prs.map(p => [p.number, p.parked, !!p.item, p.author])).toEqual([[1, "handoff", false, "napes"], [2, "float", true, "napes"]]);
  expect(work.issues.map(r => r.number)).toEqual([5]);
  expect(issues[0]).not.toHaveProperty("parked");  // the rows given are copied, not marked
  expect(work.stacks.map(s => s.prs.map(p => p.number))).toEqual([[1, 2]]);
});

test("today's local date", () => {
  const d = new Date(2026, 11, 28, 23, 30);
  expect(localToday(d.getTime())).toBe("2026-12-28");
});
