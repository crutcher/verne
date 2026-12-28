// Tests of tools/typescript/lib/schedule.ts (#829): the schedule project's reads, ported from
// tools/python/schedule.py, on made-up GraphQL answers. The port's PR compares them with schedule.py's on
// the live project's recorded answers.
import { expect, test } from "bun:test";
import { actualDays, actualRates, closedRate, type Gh, isEpic, issueRow, items, iterationsOf, median, project, queueOptions, queueState, type Row, scheduled } from "../lib/schedule.ts";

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
