// Tests of tools/typescript/src/trajectory.ts (#2117, ported from tools/python/trajectory_test.py): the
// forecast from lib/schedule.ts's room and packing and the milestones' ETAs, the planning log's steps,
// the open decisions, the queue state, the bands by day, the domain view and the coverage map; then the
// whole file on a small made-up GitHub. The port's PR compares the file with trajectory.py's on the live
// project's recorded answers.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { capturing } from "../lib/output.ts";
import type { Row } from "../lib/schedule.ts";
import {
  bandsByDay, budgetForecast, coverage, coverageView, decisionsOf, domainMap, domains, type Env, handoffView, type Issue, isLog, LADDER, lead, libraryView,
  LEAD_CHARS, loadRung, main, milestoneEtas, placeQueue, planSteps, prRefs, pyInt, queueOf, scaled, shortName, spreadOf, stateOf, testRung, testsView, upstreamOf,
} from "./trajectory.ts";

let tmp = "";
beforeEach(() => { tmp = mkdtempSync(join(tmpdir(), "trajectory-test-")); });
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

const item = (number: number, o: { layers?: boolean[]; labels?: string[]; status?: string | null; blockers?: number[]; milestone?: string } = {}) => ({
  number, layers: (o.layers ?? []).map(done => ({ done })), labels: o.labels ?? [], status: o.status ?? null, blockers: o.blockers ?? [],
  ...(o.milestone ? { milestone: o.milestone } : {}),
}) as any;

test("types: an upstream report's label says which; a log by type, or by number with none", () => {
  expect(upstreamOf({ type: "Upstream report" }, ["upstream-rattle"])).toBe("rattle");
  expect(upstreamOf({ type: "Upstream report" }, [])).toBe("julia");
  expect(upstreamOf({ type: "Task" }, ["upstream-julia"])).toBeNull();
  expect(upstreamOf({ type: null }, ["upstream-julia"])).toBe("julia");
  expect(upstreamOf({ type: null }, ["patched-julia", "repair:ready"])).toBe("julia");
  expect(upstreamOf({ type: "Bug" }, ["upstream-julia", "claim:any"])).toBeNull();
  expect(upstreamOf({ type: null }, ["bug"])).toBeNull();
  expect(isLog({ number: 1500, type: "Log" })).toBe(true);
  expect(isLog({ number: 246, type: "Task" })).toBe(false);
  expect(isLog({ number: 246, type: null })).toBe(true);
});

/** An open row as lib/schedule.ts's `scheduled` gives it, with what `derive` reads. */
const task = (n: number, milestone: string | null = null, h: number | null = null, l: number | null = null, epic = false, blockers: number[] = []) =>
  ({ number: n, milestone, epic, blockers, estimate: h, est_layers: l }) as unknown as Row;

test("queue places count open layers", () => {
  const items = [item(1), item(2, { layers: [true, false, false] }), item(3)];
  placeQueue(items);
  expect(items.map(i => i.queue)).toEqual([1, 3, 4]);
});

test("the cone is derive at the fast, measured and slow room", () => {
  const cap = { budget: [4, 100], default: [1, 1] };
  const rows = [...[1, 2, 3, 4, 5, 6, 7, 8].map(n => task(n, n < 5 ? "M1" : "M2", 1)), task(20, "M2", null, null, true)];
  // Days of 1 to 7 hours (and one of 60): the quartiles, 2.5 and 5.5, over the median, 4.
  expect(spreadOf([1, 2, 3, 4, 5, 6, 60])).toEqual([5.5 / 4, 2.5 / 4]);
  const [etas, ends, clears] = budgetForecast(rows, cap, [1.5, 0.5], "2026-12-25");
  // Measured: 4 an iteration, so #1-#4 today and #5-#8 tomorrow; fast, 6 an iteration; slow, 2.
  expect(etas.get(5)).toEqual({ from: "2026-12-25", mid: "2026-12-26", to: "2026-12-27", days_from: 0, days_mid: 1, days_to: 2 });
  const days = (e: any) => [e.days_from, e.days_mid, e.days_to];
  expect(days(ends.get("M1"))).toEqual([0, 0, 1]);
  expect(days(ends.get("M2"))).toEqual([1, 1, 3]);
  expect([clears!.days_mid, clears!.days_to]).toEqual([1, 3]);
  // A task count for room scales too, never below one.
  expect(scaled(8, 0.01)).toBe(1);
  expect(spreadOf([0, 0, 0])).toEqual([1, 1]);
  expect(spreadOf([5])).toEqual([1, 1]);
  // Days before the record starts don't count; a quiet day inside it does.
  expect(spreadOf([0, 0, 2, 0, 4, 6])).toEqual(spreadOf([2, 0, 4, 6]));
});

test("coverage counts tasks, not epics", () => {
  expect(coverage([task(1, null, 2, 1), task(2, null, 0.5), task(3), task(4, null, null, null, true)])).toEqual({ tasks: 3, hours: 2, layers: 1 });
});

test("milestone ETAs and statuses", () => {
  const queue = [item(1, { milestone: "M1" }), item(2, { layers: [false, false], milestone: "M2" }), item(3, { milestone: "M1" }), item(4, { milestone: "M4" })];
  placeQueue(queue);
  queue.forEach((i, k) => { const d = [1, 3, 4, null][k]; i.eta = d && { days_mid: d }; });
  const ms = ([["M1", 2], ["M2", 1], ["M3", 0], ["M5", 3], ["M4", 1]] as const).map(([title, open]) => ({ title, open, closed: 1, due: null }));
  queue[3].eta = null;  // as if its median trial ran past the horizon
  const byTitle = (rows: any[]): Record<string, any> => Object.fromEntries(rows.map(m => [m.title, m]));
  let out = byTitle(milestoneEtas(ms, queue, { enough: true }));
  expect(Object.fromEntries(Object.entries<any>(out).map(([t, m]) => [t, m.status]))).toEqual({ M1: "eta", M2: "eta", M3: "done", M5: "unqueued", M4: "beyond" });
  // M1's ETA is its last item's, #3, behind M2's two layers in rank order.
  expect([out.M1.last, out.M1.queue, out.M1.left]).toEqual([3, 4, 2]);
  expect(out.M1.eta.days_mid).toBe(4);
  expect(out.M2.left).toBe(2);
  expect(out.M1.short).toBe("M1");  // no name in the title: the code
  const short = milestoneEtas(ms, queue, { enough: false }).map(m => [m.title, m.status]);
  expect(short).toEqual([["M1", "history"], ["M2", "history"], ["M3", "done"], ["M5", "unqueued"], ["M4", "history"]]);
  // With the forecast's milestone ETAs and the project's planned days, those are read instead.
  out = byTitle(milestoneEtas(ms, queue, { enough: true }, new Map([["M1", { days_mid: 9 }]]), new Map([["M1", ["2026-12-27", "Day 3"]]])));
  expect([out.M1.eta, out.M1.planned]).toEqual([{ days_mid: 9 }, { date: "2026-12-27", day: "Day 3" }]);
  expect(out.M2.status).toBe("beyond");
});

test("a milestone's short name: the name after the code, cut at a break when long, else the description's or the code", () => {
  expect(shortName("M9 Parametric types")).toBe("Parametric types");
  expect(shortName("M10: Exceptions and text")).toBe("Exceptions and text");
  expect(shortName("T6 \u2014 TypeScript tooling")).toBe("TypeScript tooling");
  expect(shortName("T1 Generative and differential testing")).toBe("Generative and differential testing");
  expect(shortName("M8 Heap and arrays: vectors, dicts, sets and the GC barrier")).toBe("Heap and arrays");
  // Long, with no break to cut at: kept whole.
  expect(shortName("M4 one two three four five six")).toBe("one two three four five six");
  expect(shortName("M3", "Collections: arrays and dicts.\nMore.")).toBe("Collections");
  expect(shortName("M3", "A very long first sentence with no break at all in it")).toBe("M3");
  expect(shortName("M3")).toBe("M3");
  expect(shortName("Backlog")).toBe("Backlog");
  // A code is a whole word: "M3x" has none.
  expect(shortName("M3x Lexer")).toBe("M3x Lexer");
});

test("plan steps: the log's headings, newest first", () => {
  const steps = planSteps([
    { body: "## Plan step 1 (2026-12-24): first cleanup\n\nThe cleanup.\n\nMore.", createdAt: "2026-12-24T16:40:16Z", url: "u1" },
    { body: "A note, not a step.", createdAt: "2026-12-24T17:00:00Z", url: "u2" },
    { body: "## Plan step 2: re-rank\r\n\r\nMoved M9 up.", createdAt: "2026-12-25T09:00:00Z", url: "u3" },
  ]);
  expect(steps.map(s => [s.n, s.date, s.title, s.lead])).toEqual([[2, "2026-12-25", "re-rank", "Moved M9 up."], [1, "2026-12-24", "first cleanup", "The cleanup."]]);
  expect(pyInt("\u0661\u0662")).toBe(12);  // Python's int() reads any script's digits
});

const URL = "https://github.com/o/r/issues/";
const decision = (number: number, body: string, ...comments: [number, string][]) => ({
  number, title: `t${number}`, url: `${URL}${number}`, body, createdAt: "2026-12-20T00:00:00Z",
  comments: comments.map(([k, b]) => ({ url: `${URL}${number}#c${k}`, createdAt: `2026-12-2${k}T00:00:00Z`, body: b })),
});

test("decisions: the latest question, and whether an answer followed", () => {
  const out = decisionsOf([
    decision(1, "Part of #9.", [1, "**Decision: where state lives**\n\n(A) or (B)?"], [2, "**Decision (maintainer, 2026-12-22): (A).**"],
      [3, "**Handed off** #5"], [4, "**Decision needed: what `===` says**"]),
    decision(2, "**Decision for the maintainer: which table?**", [2, "**Maintainer's answer:** the host's"]),
    decision(3, "A bug.", [1, "**Layer plan.** With a question at the end."], [2, "More cases."])]);
  expect(out.map(d => [d.number, d.waiting])).toEqual([[1, true], [3, true], [2, false]]);
  const [one, three, two] = out;
  expect([one!.question!.url, one!.answer!.url]).toEqual([`${URL}1#c4`, `${URL}1#c2`]);
  expect(one!.question!.lead).toBe("Decision needed: what `===` says");
  expect([three!.question!.url, three!.answer]).toEqual([`${URL}3#c1`, null]);
  // The body asks and a comment answers: the question is the issue itself, and it no longer waits.
  expect([two!.question!.url, two!.answer!.url]).toEqual([`${URL}2`, `${URL}2#c2`]);
  const [none] = decisionsOf([decision(4, "Which one?", [1, "Status."])]);
  expect([none!.question, none!.answer, none!.waiting]).toEqual([null, null, true]);
  expect([...lead(`**Question** ${"x".repeat(400)}`)].length).toBe(LEAD_CHARS);
  expect(lead("\n  \r\n**Question** é" + "\u00e9".repeat(300))).toEndWith("é…");
});

test("the queue state, in order of precedence", () => {
  expect(stateOf(item(1, { labels: ["decision"], status: "In progress" }))).toBe("decision");
  expect(stateOf(item(1, { status: "In review" }))).toBe("review");
  expect(stateOf(item(1, { labels: ["status:in-progress"] }))).toBe("progress");
  expect(stateOf(item(1, { status: "In Progress" }))).toBe("progress");
  expect(stateOf(item(1, { status: "In Progress", labels: ["status:ready-for-review"] }))).toBe("review");
  expect(stateOf(item(1, { status: "Todo", blockers: [4] }))).toBe("blocked");
  expect(stateOf(item(1, { status: "Ready" }))).toBe("ready");
  expect(stateOf(item(1, { status: "Todo" }))).toBe("backlog");
});

test("bands by day; a claim on a later day is still now", () => {
  const band = bandsByDay([[1, "ready", "2026-12-24"], [2, "ready", "2026-12-25"], [3, "ready", "2026-12-26"], [4, "backlog", "2026-12-27"],
    [5, "blocked", "2026-12-28"], [6, "ready", null]], "2026-12-25");
  expect(Object.fromEntries(band)).toEqual({ 1: "now", 2: "now", 3: "next", 4: "soon", 5: "later", 6: "later" });
  expect(Object.fromEntries(bandsByDay([[99, "review", "2027-01-03"], [98, "decision", null]], "2026-12-25"))).toEqual({ 99: "now", 98: "now" });
});

const qitem = (number: number, o: { parent?: number; type?: string | null; labels?: string[]; status?: string | null } = {}) => ({
  number, title: `t${number}`, url: `u${number}`, type: o.type === undefined ? "Task" : o.type, labels: o.labels ?? [], parent: o.parent ?? null, status: o.status ?? null,
});

test("queue_of: an epic's tasks are queued and a task's layers are not; Handoff and Float stay out", () => {
  const items = [qitem(1, { type: "Epic" }), qitem(2, { parent: 1 }), qitem(3, { parent: 2 }), qitem(4, { labels: ["epic"], type: null }), qitem(5, { parent: 4 }),
    qitem(6, { parent: 99 }),  // a parent that is closed, or outside the project
    qitem(7, { type: "Log" }), qitem(8, { type: "Upstream report", labels: ["upstream-rattle"] })];
  let [queue, upstream, parked] = queueOf(items);
  expect(queue.map(i => i.number)).toEqual([1, 2, 4, 5, 6]);
  expect(upstream.rattle!.map(i => i.number)).toEqual([8]);
  expect(Object.keys(upstream)).toEqual(["julia", "rattle"]);
  expect(parked).toEqual([]);
  [queue, , parked] = queueOf([qitem(1, { status: "Handoff" }), qitem(2, { labels: ["float"], status: "Backlog" }),
    qitem(3, { labels: ["handoff"], status: "Ready" }),  // triaged: in the queue
    qitem(4, { status: "Float" })]);
  expect(queue.map(i => i.number)).toEqual([3]);
  expect(parked.map(i => [i.number, i.parked])).toEqual([[1, "handoff"], [2, "float"], [4, "float"]]);
});

test("the Handoff view ages PRs, keeps the stack order, and counts Handoff and Float apart", () => {
  const pr = (n: number, base: string, head: string, parked: string | null) => ({ number: n, title: `t${n}`, url: `p${n}`, author: "napes",
    mergeable: "MERGEABLE", parked, created: "2026-12-20T01:00:00Z", base, head });
  const view = handoffView([], [{ base: "main", main: true, prs: [pr(5, "main", "a", "float"), pr(6, "a", "b", "float")] }], "2026-12-24");
  expect(view.stacks[0]!.prs.map(p => [p.number, p.age, p.parked])).toEqual([[5, 4, "float"], [6, 4, "float"]]);
  const bare = (n: number, parked: string | null) => ({ number: n, title: `t${n}`, url: `p${n}`, parked, created: null });
  const counted = handoffView([{ parked: "handoff" }, { parked: "handoff" }, { parked: "float" }],
    [{ base: "main", main: true, prs: [bare(5, "float"), bare(6, "handoff"), bare(7, null)] }, { base: "main", main: true, prs: [bare(8, "float")] }], "2026-12-24");
  // #7 is only the base of a parked PR: in neither count.
  expect(counted.counts).toEqual({ handoff: { prs: 1, issues: 2 }, float: { prs: 2, issues: 1 } });
  expect(counted.stacks[0]!.prs[0]!.age).toBeNull();
});

test("the domain map: the fenced block, or none", () => {
  const body = 'Intro.\n\n```domains\n[{"id": "types", "name": "Types", "group": "julia", "expected": 40, "summary": "s", "basis": "b"}, {"id": "ci", "expected": "5"}]\n```\n\nAfter.';
  expect(domainMap(body)).toEqual([
    { id: "types", name: "Types", group: "julia", expected: 40, summary: "s", basis: "b" },
    { id: "ci", name: "ci", group: "tooling", expected: 5, summary: "", basis: "" }]);
  expect(domainMap("```json\n[]\n```")).toEqual([]);
  expect(domainMap(null)).toEqual([]);
});

const pr = (number: number, title: string, body: string | null = "", merged = "2026-12-20") => ({ number, title, body, url: `p${number}`, mergedAt: merged });
const set = (s: Set<number>) => [...s].sort((a, b) => a - b);

test("a PR's issues: whole #N tokens in its title; else its body's closing or part-of words", () => {
  let known = new Set([1224, 22, 1]);
  expect(set(prRefs(pr(1, "types: x, #1224 layer 4b-2"), known))).toEqual([1224]);
  expect(set(prRefs(pr(1, "fix #22 and #1"), known))).toEqual([1, 22]);
  expect(set(prRefs(pr(1, "see #12245 and a#22 and x/#1"), known))).toEqual([]);
  known = new Set([1224, 1340, 1264]);
  expect(set(prRefs(pr(1, "types bounds", "Layer 4a of #1224.\nSee #1340."), known))).toEqual([1224]);
  expect(set(prRefs(pr(1, "gate", "Closes #1264. For #1224."), known))).toEqual([1224, 1264]);
  expect(set(prRefs(pr(1, "#1224 x", "Closes #1264."), known))).toEqual([1224]);
  expect(set(prRefs(pr(1, "y", null), known))).toEqual([]);
  expect(set(prRefs(pr(1, "y", "Prefixes #1264, éof #1224"), known))).toEqual([]);  // not whole words
});

const issue = (number: number, o: { labels?: string[]; open?: boolean; parent?: number; subs?: [number, boolean][]; type?: string | null; reason?: string; closed?: string } = {}): Issue => ({
  number, title: `t${number}`, url: `u${number}`, open: o.open ?? true, reason: o.reason ?? null, type: o.type === undefined ? "Task" : o.type,
  labels: o.labels ?? [], parent: o.parent ?? null, closed: o.closed ?? null, subs: (o.subs ?? []).map(([n, done]) => ({ number: n, title: `t${n}`, url: `u${n}`, done })),
});
const DMAP = [{ id: "types", name: "Types", group: "julia", expected: 20, summary: "", basis: "" }, { id: "ci", name: "CI", group: "tooling", expected: 2, summary: "", basis: "" }];
const runDomains = (issues: Issue[], prs: any[], band: Record<number, string> = {}, info: Record<number, any> = {}) =>
  domains(DMAP, issues, prs, new Map(Object.entries(band).map(([k, v]) => [Number(k), v])), new Map(Object.entries(info).map(([k, v]) => [Number(k), v])));

test("domains: done, scheduled, pending and unplanned", () => {
  const issues = [
    issue(1, { labels: ["domain:types", "area:types"], open: false, closed: "2026-12-20" }),
    issue(2, { labels: ["domain:types", "area:types"], open: false, closed: "2026-12-22" }),
    issue(3, { labels: ["domain:types", "area:eval"], subs: [[30, true], [31, false], [32, false]] }),
    issue(30, { labels: ["domain:types"], open: false, parent: 3 }), issue(31, { labels: ["domain:types"], parent: 3 }),
    issue(32, { labels: ["domain:types"], parent: 3 }), issue(4, { labels: ["domain:types", "area:types"] }),
  ];
  const prs = [pr(100, "a, #1"), pr(101, "b, #1"), pr(102, "c, #1"), pr(103, "d", "Closes #30."), pr(104, "e, #2")];
  const d = runDomains(issues, prs, { 3: "next", 4: "later" }, { 3: { queue: 1, eta: { from: "x" } } })[0];
  // Done: #1's three PRs, #2's one, #3's layer #30. Scheduled: #3's two open layers.
  // Pending: #4, estimated at the mean of the closed chunks' sizes (2) less none done.
  expect([d.done, d.scheduled, d.pending, d.unplanned, d.over]).toEqual([5, 2, 2, 11, false]);
  expect(d.mean).toBe(2);
  const chunks = Object.fromEntries(d.areas.flatMap((a: any) => a.chunks.map((c: any) => [c.number, c])));
  expect(Object.keys(chunks).map(Number).sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);  // the layers #30-#32 are inside #3, not chunks
  expect(chunks[3].state).toBe("scheduled");
  expect([chunks[3].layers_done, chunks[3].layers_left, chunks[3].estimated]).toEqual([1, 2, false]);
  expect(chunks[3].prs.map((p: any) => p.number)).toEqual([103]);
  expect(chunks[3].eta).toEqual({ from: "x" });
  expect([chunks[4].state, chunks[4].layers_left, chunks[4].estimated]).toEqual(["pending", 2, true]);
  expect(d.areas.map((a: any) => a.area)).toEqual(["area:eval", "area:types"]);
  // In an area: open chunks by rank, then done ones newest first.
  expect(d.areas[1].chunks.map((c: any) => c.number)).toEqual([4, 2, 1]);
});

test("domains: over its size, and a closed chunk with no PR counts one", () => {
  const d = runDomains([1, 2, 3].map(n => issue(n, { labels: ["domain:ci", "area:testing"], open: false })), [])[1];
  expect([d.done, d.unplanned, d.over]).toEqual([3, 0, true]);
});

test("domains: Unassigned catches missing and unknown domains", () => {
  const out = runDomains([issue(1), issue(2, { labels: ["domain:nope"] }), issue(3, { labels: ["domain:ci"] })], []);
  expect(out.map(d => d.id)).toEqual(["types", "ci", "unassigned"]);
  const un = out.at(-1);
  expect([un.group, un.expected, un.chunks]).toEqual(["unassigned", 0, 2]);
  expect(un.areas[0].area).toBe("(no area)");
});

test("domains: logs, upstream reports, epics and the not planned are not chunks", () => {
  const out = runDomains([issue(1, { type: "Log" }), issue(2, { labels: ["upstream-julia"], type: null }), issue(3, { type: "Upstream report" }),
    issue(4, { labels: ["epic"], subs: [[5, false]] }), issue(5, { labels: ["domain:ci"], parent: 4 }),
    issue(6, { labels: ["domain:ci"], open: false, reason: "NOT_PLANNED" })], []);
  expect(out.map(d => d.id)).toEqual(["types", "ci"]);  // no Unassigned: nothing lands there
  expect(out[1].areas.flatMap((a: any) => a.chunks.map((c: any) => c.number))).toEqual([5]);  // an epic's task is a chunk
  const d = runDomains([issue(1, { labels: ["domain:ci"] })], [])[1];
  expect([d.pending, d.mean]).toEqual([1, 1]);  // no closed chunks: estimated at one
});

const covFile = (): any => ({
  measured: "2026-12-26", verne: "cef8551ab", julia: "1.14.0-rc1", julia_commit: "31c5bbd047",
  roots: { base: { module: "Base" }, stdlib: { module: "Main", packages: { Dates: "in-tree", Pkg: "external" }, not_measured: { X: "no src/" } } },
  gaps: [["docstrings", "#2076", "R7"], ["modules", "#1998 (survey)"], ["unclassified", "—"]],
  files: [["base", "base/", "base/array.jl", 10, 4, [[0, 5], [2, 1]]], ["base", "base/compiler/", "base/compiler/ir.jl", 30, 30, []],
    ["base", "base/", "base/tuple.jl", 20, 10, [[1, 2]]], ["stdlib", "Dates", "stdlib/Dates/src/types.jl", 8, 2, [[0, 6]]],
    ["stdlib", "Pkg", "stdlib/Pkg/src/Pkg.jl", 1, 1, []]],
});

test("the coverage map: roots, groups and files with totals, and the gaps' issues", () => {
  const v = coverageView(covFile(), "2026-12-28");
  expect([v.age_days, v.verne, v.julia, v.issues_url]).toEqual([2, "cef8551ab", "1.14.0-rc1", "https://github.com/crutcher/verne/issues/"]);
  const [base, std] = v.roots;
  expect([base.name, base.module, base.statements, base.lower]).toEqual(["Base", "Base", 60, 44]);
  // Groups by statements, largest first; files too.
  expect(base.groups.map((g: any) => [g.name, g.statements, g.lower])).toEqual([["base/", 30, 14], ["base/compiler/", 30, 30]]);
  expect(base.groups[0].files.map((f: any) => f.name)).toEqual(["tuple.jl", "array.jl"]);
  expect(base.groups[0].files[1].gaps).toEqual([[0, 5], [2, 1]]);
  expect([std.name, std.module, std.lower, std.not_measured]).toEqual(["stdlib", "Main", 3, { X: "no src/" }]);
  // A package fetched from outside Julia's tree is marked, so the console links no source for it.
  expect(std.groups.map((g: any) => [g.name, g.external ?? false])).toEqual([["Dates", false], ["Pkg", true]]);
  expect(v.gaps).toEqual([{ name: "docstrings", issue: 2076, survey: false, code: "R7" }, { name: "modules", issue: 1998, survey: true, code: null },
    { name: "unclassified", issue: null, survey: false, code: null }]);
});

test("the ladder: a unit's load rung by parse and the share that lowers, its tests' rung by those that agree", () => {
  expect(LADDER).toHaveLength(9);
  expect([loadRung(4, 1, false), loadRung(4, 0), loadRung(4, 1), loadRung(4, 2), loadRung(4, 3), loadRung(4, 4), loadRung(0, 0)])
    .toEqual([0, 1, 2, 3, 4, 5, 5]);
  expect([testRung(undefined), testRung({ extracted: 0, agree: 0 }), testRung({ extracted: 3, agree: 0 }), testRung({ extracted: 3, agree: 1 }),
    testRung({ extracted: 3, agree: 3 })]).toEqual([null, null, 6, 7, 8]);
  const c = covFile();
  c.files.push(["base", "base/compiler/", "base/compiler/bad.jl", 2, 0, [], -1]);
  const v = coverageView(c, "2026-12-28");
  expect(v.ladder).toEqual(LADDER);
  const [base] = v.roots;
  const file = (p: string) => base.groups.flatMap((g: any) => g.files).find((f: any) => f.path === p);
  expect([file("base/array.jl").ladder, file("base/compiler/ir.jl").ladder]).toEqual([[2, null], [5, null]]);
  expect([file("base/compiler/bad.jl").parse, file("base/compiler/bad.jl").ladder]).toEqual([-1, [0, null]]);
  expect(file("base/array.jl")).not.toHaveProperty("parse");
  // A group is not parsed only when none of its files is: base/compiler/ lowers 30 of 32.
  expect(base.groups.map((g: any) => [g.name, g.ladder])).toEqual([["base/compiler/", [4, null]], ["base/", [2, null]]]);
  // A root rolls up its files: Base lowers 44 of 62.
  expect([base.statements, base.lower, base.ladder]).toEqual([62, 44, [3, null]]);
});

test("a bad coverage file is refused", () => {
  for (const broken of [(c: any) => delete c.verne, (c: any) => c.files.push(["other", "x", "x.jl", 1, 1, []]),
    (c: any) => c.files.push(["base", "base/", "x.jl", 1, 2, []]), (c: any) => c.files.push(["base", "base/", "x.jl", 2, 1, [[9, 1]]])]) {
    const c = covFile();
    broken(c);
    expect(() => coverageView(c, "2026-12-26")).toThrow(/^coverage: /);
  }
});

const COUNT_KEYS = ["tests", "extracted", "agree", "passing", "known", "differ", "timeout", "refused", "julia_error", "no_throw", "skipped"];
const counts = ({ agree = 0, known = 0, refused = 0, julia_error = 0, skipped = 0, passing = 0 } = {}) => {
  const extracted = agree + known + refused + julia_error;
  return { tests: extracted + skipped, extracted, agree, passing, known, differ: 0, timeout: 0, refused, julia_error, no_throw: 0, skipped };
};

/** `julia_tests.ts coverage --json`'s export, on `covFile`'s map: two test files of base/, one of Dates,
 * and an area the map has no group for. */
function testsFile(): any {
  const blk = [{ blocker: "R3001 eval.params.type_var", programs: 2, issues: "#2544" }];
  return {
    measured: "2026-12-25", verne: "abc1234567", julia: "1.14.0-rc1", julia_commit: "31c5bbd047", counts: COUNT_KEYS,
    totals: counts({ agree: 6, known: 1, refused: 4, julia_error: 1, skipped: 3, passing: 5 }),
    roots: { base: counts({ agree: 5, known: 1, refused: 3, skipped: 2, passing: 4 }), stdlib: counts({ agree: 1, refused: 1, julia_error: 1, skipped: 1, passing: 1 }) },
    areas: [
      { root: "base", group: "base/", files: 2, counts: counts({ agree: 4, known: 1, refused: 2, skipped: 2, passing: 3 }), blockers: blk },
      { root: "base", group: "base/strings/", files: 1, counts: counts({ agree: 1, refused: 1, passing: 1 }), blockers: [] },
      { root: "stdlib", group: "Dates", files: 1, counts: counts({ agree: 1, refused: 1, julia_error: 1, skipped: 1, passing: 1 }), blockers: [] }],
    files: [
      { test: "test/arrayops.jl", root: "base", group: "base/", file: "base/array.jl", counts: counts({ agree: 3, refused: 2, passing: 2 }), blockers: blk },
      { test: "test/core.jl", root: "base", group: "base/", file: null, counts: counts({ agree: 1, known: 1, skipped: 2, passing: 1 }), blockers: [] },
      { test: "test/strings/basic.jl", root: "base", group: "base/strings/", file: "base/strings/basic.jl", counts: counts({ agree: 1, refused: 1, passing: 1 }), blockers: [] },
      { test: "stdlib/Dates/test/types.jl", root: "stdlib", group: "Dates", file: "stdlib/Dates/src/types.jl",
        counts: counts({ agree: 1, refused: 1, julia_error: 1, skipped: 1, passing: 1 }), blockers: [] }],
    unmapped: ["test/compiler/x.jl"],
  };
}
const view = (tests: any = testsFile(), today = "2026-12-26") => testsView(coverageView(covFile(), today), tests, today);

test("Julia's tests: groups, files and roots get theirs", () => {
  const v = view();
  const [base, std] = v.roots;
  const group = Object.fromEntries(base.groups.map((g: any) => [g.name, g]));
  expect([group["base/"].tests.agree, group["base/"].tests.extracted, group["base/"].tests.files]).toEqual([4, 7, 2]);
  expect(group["base/"].tests.blockers).toEqual([["R3001 eval.params.type_var", 2, "#2544"]]);
  // A group no test area names has no tests: the page shows it as untested.
  expect(group["base/compiler/"]).not.toHaveProperty("tests");
  const array = group["base/"].files.find((f: any) => f.path === "base/array.jl");
  expect([array.tests.agree, array.tests.refused, array.tests.of]).toEqual([3, 2, ["test/arrayops.jl"]]);
  expect(group["base/"].files.find((f: any) => f.path === "base/tuple.jl")).not.toHaveProperty("tests");
  // The tests' rung: 3 of 5 of array.jl's agree; 4 of base/'s 7; none tested of tuple.jl or base/compiler/.
  expect([array.ladder, group["base/"].ladder, group["base/compiler/"].ladder]).toEqual([[2, 7], [2, 7], [5, null]]);
  expect(group["base/"].files.find((f: any) => f.path === "base/tuple.jl").ladder).toEqual([3, null]);
  expect([base.ladder[1], std.ladder[1]]).toEqual([7, 7]);
  expect(std.groups[0].tests.julia_error).toBe(1);
  expect([base.tests.agree, std.tests.extracted]).toEqual([5, 3]);
});

test("Julia's tests: the measurement, the orphans and the unmapped", () => {
  const t = view().tests;
  expect([t.measured, t.age_days, t.verne, t.julia_commit, t.totals.agree]).toEqual(["2026-12-25", 1, "abc1234567", "31c5bbd047", 6]);
  // base/strings/ has tests, but covFile's map has no such group.
  expect(t.orphans).toEqual(["base:base/strings/"]);
  expect(t.unmapped).toEqual(["test/compiler/x.jl"]);
});

test("libraries and sets: Base is one library of folders, each stdlib package a library", () => {
  const v = libraryView(view());
  expect(v).not.toHaveProperty("roots");
  expect(v.sets).toEqual([{ id: "base", name: "base", module: "Base", libraries: 1, not_measured: {} },
    { id: "stdlib", name: "stdlib", module: "Main", libraries: 2, not_measured: { X: "no src/" } }]);
  expect(v.libraries.map((l: any) => [l.name, l.sets, l.statements, l.ladder])).toEqual([["Base", ["base"], 60, [3, 7]], ["Dates", ["stdlib"], 8, [2, 7]],
    ["Pkg", ["stdlib"], 1, [5, null]]]);
  const [base, dates, pkg] = v.libraries;
  // base/'s files are Base's own; base/compiler/ is its folder `compiler`.
  expect(base.files.map((f: any) => f.path)).toEqual(["base/tuple.jl", "base/array.jl"]);
  expect(base.folders.map((f: any) => [f.name, f.path, f.files.length])).toEqual([["compiler", "base/compiler/", 1]]);
  expect([base.tests.agree, dates.tests.extracted, dates.folders, pkg.external, dates.external ?? false]).toEqual([5, 3, [], true, false]);
});

test("two test files of one file are summed", () => {
  const tests = testsFile();
  tests.files[1].file = "base/array.jl";
  const array = view(tests).roots[0].groups[0].files.find((f: any) => f.path === "base/array.jl");
  expect([array.tests.agree, array.tests.of]).toEqual([4, ["test/arrayops.jl", "test/core.jl"]]);
});

test("a map on another Julia is kept and marked stale", () => {
  // The inventory's export lags a change of reference (#3292): the map stays, marked with both Julias.
  const cov = view({ ...testsFile(), julia: "1.14.0-rc2", julia_commit: "ca0c5c992f" });
  expect(cov.stale).toEqual({ julia: "1.14.0-rc1", julia_commit: "31c5bbd047", reference: "1.14.0-rc2", reference_commit: "ca0c5c992f" });
  expect(cov).toHaveProperty("tests");
  expect(view()).not.toHaveProperty("stale");
});

test("a bad tests export is refused", () => {
  for (const broken of [(t: any) => delete t.verne, (t: any) => { t.areas[0].counts.agree += 1; }, (t: any) => delete t.totals.refused,
    (t: any) => { t.files[0].counts.passing = 99; }]) {
    const t = testsFile();
    broken(t);
    expect(() => view(t)).toThrow(/^tests: /);
  }
  const t = testsFile();
  delete t.totals.refused;
  expect(() => view(t)).toThrow("tests: the totals's counts aren't the export's ['tests', 'extracted', 'agree',");
});

// ---- The whole file, on a small made-up GitHub

const NOW = Date.parse("2026-12-28T10:55:00Z");
const ago = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString().replace(/\.\d+Z$/, "Z");
const page = (nodes: unknown[]) => ({ pageInfo: { hasNextPage: false, endCursor: null }, nodes });
const repo = (n: number) => ({ number: n, state: "OPEN", repository: { nameWithOwner: "crutcher/verne" } });

/** The project: #10 (two layers, one done) and #13 in M1, Ready and In Progress, in Day 1 and Day 2; the
 * epic #17; a log, an upstream report and a Handoff issue; one closed task with actuals. */
function fakeEnv(): Env {
  const projectAnswer = { user: { projectsV2: { nodes: [{ id: "P", title: "Verne schedule", fields: { nodes: [
    { id: "R", name: "Rank" }, { id: "S", name: "Status", options: [{ id: "s1", name: "Ready" }] },
    { id: "I", name: "Iteration", configuration: { duration: 1, iterations: [{ id: "d1", title: "Day 1", startDate: "2026-12-28", duration: 1 },
      { id: "d2", title: "Day 2", startDate: "2026-12-29", duration: 1 }], completedIterations: [] } },
  ] } }] } } };
  const console_ = (n: number, more: any = {}, status: string | null = null) => ({
    status: status ? { name: status } : null, kind: { name: "Feature" }, rank: { number: n * 10.0 },
    content: { number: n, title: `t${n}`, state: "OPEN", url: `u${n}`, createdAt: "2026-12-01T00:00:00Z", closedAt: null, issueType: { name: "Task" },
      milestone: { title: "M1 Lexer" }, labels: { nodes: [] }, parent: null, subIssues: { nodes: [] }, blockedBy: { nodes: [] }, ...more },
  });
  const consoleItems = { node: { items: page([
    console_(10, { subIssues: { nodes: [{ number: 11, title: "t11", state: "CLOSED", url: "u11" }, { number: 12, title: "t12", state: "OPEN", url: "u12" }] },
      labels: { nodes: [{ name: "bug" }, { name: "domain:types" }] } }, "Ready"),
    console_(13, { blockedBy: { nodes: [repo(10)] } }, "In Progress"),
    console_(17, { issueType: { name: "Epic" } }),
    console_(39, { issueType: { name: "Log" }, milestone: null }),
    console_(15, { issueType: { name: "Upstream report" }, labels: { nodes: [{ name: "upstream-rattle" }] }, milestone: null }),
    console_(16, { milestone: null }, "Handoff"),
    { content: {} },
  ]) } };
  const srow = (n: number, more: any = {}, node: any = {}) => ({ id: `PI${n}`, ...node,
    content: { id: `I${n}`, number: n, title: `t${n}`, state: "OPEN", url: `u${n}`, milestone: { title: "M1 Lexer" }, labels: { nodes: [] }, ...more } });
  const scheduleItems = { node: { items: page([
    srow(10, {}, { iteration: { title: "Day 1", iterationId: "d1", startDate: "2026-12-28" }, est_h: { number: 2.0 }, est_l: { number: 1.0 } }),
    srow(13, { blockedBy: { nodes: [repo(10)] } }, { iteration: { title: "Day 2", iterationId: "d2", startDate: "2026-12-29" }, est_h: { number: 0.5 } }),
    srow(17, { issueType: { name: "Epic" } }),
    srow(5, { state: "CLOSED", closedAt: ago(5) }, { act_h: { number: 3.0 }, act_l: { number: 1.0 } }),
    srow(6, { state: "CLOSED", closedAt: ago(30) }, { act_h: { number: 1.5 }, act_l: { number: 2.0 } }),
  ]) } };
  const repoIssues = { repository: { issues: page([
    { number: 10, title: "t10", state: "OPEN", url: "u10", issueType: { name: "Task" }, labels: { nodes: [{ name: "domain:types" }, { name: "area:eval" }] }, parent: null,
      subIssues: { nodes: [{ number: 11, title: "t11", state: "CLOSED", url: "u11" }, { number: 12, title: "t12", state: "OPEN", url: "u12" }] } },
    { number: 5, title: "t5", state: "CLOSED", stateReason: "COMPLETED", url: "u5", closedAt: ago(5), issueType: null, labels: { nodes: [{ name: "domain:types" }] }, parent: null, subIssues: { nodes: [] } },
    { number: 13, title: "t13", state: "OPEN", url: "u13", issueType: null, labels: { nodes: [] }, parent: null, subIssues: { nodes: [] } },
  ]) } };
  const prNode = { id: "PI_pr", status: { name: "Float" }, agent: null, content: { id: "PR_7", number: 7, title: "a float", state: "OPEN", url: "p7",
    createdAt: "2026-12-26T00:00:00Z", mergeable: "MERGEABLE", baseRefName: "main", headRefName: "f", author: { login: "napes" }, labels: { nodes: [] }, commits: { nodes: [] } } };
  const graphql = (query: string) => {
    if (query.includes("projectsV2")) return projectAnswer;
    if (query.includes("repository(owner")) return repoIssues;
    if (query.includes("est_h:")) return scheduleItems;
    if (query.includes("... on PullRequest")) return { node: { items: page([prNode]) } };
    return consoleItems;
  };
  const read = (...args: string[]) => {
    if (args.includes("merged")) return JSON.stringify([{ mergedAt: ago(1) }, { mergedAt: ago(2) }]);
    return JSON.stringify([{ id: "PR_7", number: 7, title: "a float", state: "OPEN", url: "p7", createdAt: "2026-12-26T00:00:00Z", baseRefName: "main",
      headRefName: "f", author: { login: "napes" }, labels: [] }]);
  };
  const answers: Record<string, unknown> = {
    "issue list -R crutcher/verne --state all": [{ number: 2, title: " Domain map ", body: '```domains\n[{"id": "types", "name": "Types", "group": "julia", "expected": 4}]\n```' }],
    "pr list": [{ number: 100, title: "lexer, #10", body: "", url: "p100", mergedAt: "2026-12-27T00:00:00Z" }, { number: 101, title: "x", body: "Closes #5.", url: "p101", mergedAt: null }],
    "issue view 1340": { comments: [{ body: "## Plan step 3 (2026-12-27): re-rank\n\nMoved #10 up.", createdAt: "2026-12-27T08:00:00Z", url: "c3" }] },
    "issue list -R crutcher/verne --label decision": [decision(20, "**Decision: which lexer?** é")],
    "api repos/crutcher/verne/milestones": [
      { title: "M10 Later", open_issues: 0, closed_issues: 2, due_on: null, description: null },
      { title: "M1 Lexer", open_issues: 3, closed_issues: 1, due_on: "2027-01-01T00:00:00Z", description: "Tokens." },
      { title: "M2 Parser", open_issues: 1, closed_issues: 0, due_on: null, description: "" }],
  };
  const gh = (...args: string[]) => {
    const key = args.join(" ");
    for (const [k, v] of Object.entries(answers)) if (key.startsWith(k)) return v;
    throw new Error(`no answer for gh ${key}`);
  };
  return { gh, schedule: { graphql, read }, now: () => NOW, today: () => "2026-12-28" };
}

test("the whole file on a small GitHub: the estimate, the queue, the panels and the milestones", () => {
  const path = join(tmp, "out", "trajectory.json");
  const run = capturing(() => main([path], fakeEnv()));
  expect(run.result).toBe(0);
  const text = readFileSync(path, "utf8");
  // The compact form, as Python's json.dump(separators=(",", ":")) writes it, with its floats.
  expect(text).toStartWith('{"generated":"2026-12-28T10:55+00:00","today":"2026-12-28","estimate":{"enough":true,"measured":true,"window":3,'
    + '"budget":[8,8],"default":[2.25,1.5],"per_iteration":null,"hours_closed":4.5,"layers_merged":2,"days":[0.0,0.0,0.0,0.0,0.0,1.5,3.0],'
    + '"factors":[1.17,0.83],');
  expect(text).toContain('"hours":2,"est_layers":1}');
  expect(text).toContain('"hours":0.5,"est_layers":null}');
  expect(text).toContain("\\u00e9");
  const data = JSON.parse(text);
  expect(data.queue.map((q: any) => [q.number, q.state, q.band, q.queue, q.labels, q.day, q.eta.days_mid])).toEqual([
    [10, "ready", "now", 1, ["bug"], "Day 1", 0], [13, "progress", "now", 2, [], "Day 2", 1], [17, "backlog", "later", 3, [], null, 1]]);
  expect(data.upstream).toEqual({ julia: [], rattle: [{ number: 15, title: "t15", url: "u15" }] });
  expect(data.handoff.issues).toEqual([{ number: 16, title: "t16", url: "u16", parked: "handoff" }]);
  expect(data.handoff.counts).toEqual({ handoff: { prs: 0, issues: 1 }, float: { prs: 1, issues: 0 } });
  expect(data.handoff.stacks[0].prs[0]).toMatchObject({ number: 7, parked: "float", age: 2, author: "napes" });
  expect(data.steps.map((s: any) => [s.n, s.date, s.title])).toEqual([[3, "2026-12-27", "re-rank"]]);
  expect(data.decisions.map((d: any) => [d.number, d.waiting, d.question.lead])).toEqual([[20, true, "Decision: which lexer? é"]]);
  expect(data.milestones.map((m: any) => [m.title, m.short, m.status, m.last, m.planned])).toEqual([
    ["M1 Lexer", "Lexer", "eta", 17, { date: "2026-12-29", day: "Day 2" }], ["M2 Parser", "Parser", "unqueued", null, null], ["M10 Later", "Later", "done", null, null]]);
  const types = data.domains[0];
  expect([types.id, types.done, types.scheduled, types.pending, types.unplanned]).toEqual(["types", 2, 1, 0, 1]);
  expect(types.areas[0].chunks.map((c: any) => [c.number, c.prs.map((p: any) => p.number)])).toEqual([[10, [100]]]);
  expect(data.domains.at(-1).id).toBe("unassigned");
  expect(run.out.toString()).toBe(`${path}: 3 queued, 1 upstream, 1 plan steps, 1 decisions waiting, room 8 agent-hours and 8 layers a day, `
    + "cone x0.83..x1.17, queue clears day 1; estimates on 2/2 tasks (hours), 1 (layers)\n");
});

test("--edges adds the two-pass planner's reasons to the queue, read before GitHub (#3382, layer c)", () => {
  const edges = join(tmp, "edges.json"), out = join(tmp, "w.json");
  const file = { radii: [], lowering: { prefixes: [], labels: [], pull_hours: { high: 4, low: 0, unknown: 4 } }, payback: { horizon_days: 4 },
    collisions: [{ issues: [10, 13], hours: 3, why: "both edit the lexer" }] };
  writeFileSync(edges, JSON.stringify(file));
  const run = capturing(() => main([out, "--edges", edges], fakeEnv()));
  expect(run.result).toBe(0);
  const data = JSON.parse(readFileSync(out, "utf8"));
  // #10 is first in the collision group and keeps its place; #13 is pushed back by it; the epic takes no place.
  expect(data.queue.map((q: any) => [q.number, q.weak?.adjustments.map((a: any) => [a.kind, a.hours]) ?? null])).toEqual([
    [10, null], [13, [["collision", 3]]], [17, null]]);
  expect(data.queue[1].weak).toMatchObject({ first: 2, place: 2, held_by: [] });
  expect(data.queue[1].weak.adjustments[0].why).toBe("collides with #10 (both edit the lexer)");
  expect(data.weak_edges).toEqual({ tasks: 2, carried: 1, far: 5, moved_far: 0, radii: [] });
  expect(run.out.toString()).toContain("weak edges: 1 of 2 tasks carry one, 0 moved 5 places or more; radii in force: none\n");
  // Without --edges the file has neither key.
  capturing(() => main([out], fakeEnv()));
  const plain = JSON.parse(readFileSync(out, "utf8"));
  expect("weak_edges" in plain || "weak" in plain.queue[0]).toBe(false);
  // A bad file stops the build before any GitHub call.
  writeFileSync(edges, JSON.stringify({ ...file, lowering: {} }));
  const env = fakeEnv();
  env.schedule = { graphql: () => { throw new Error("asked GitHub"); } } as any;
  expect(() => main([out, "--edges", edges], env)).toThrow("pull_hours");
});

test("--coverage and --tests add the map, read before GitHub; --tests alone is refused", () => {
  const cov = join(tmp, "cov.json"), tests = join(tmp, "tests.json"), out = join(tmp, "t.json");
  writeFileSync(cov, JSON.stringify(covFile()));
  writeFileSync(tests, JSON.stringify({ ...testsFile(), julia: "1.14.0-rc2", julia_commit: "ca0c5c992fdead" }));
  const run = capturing(() => main([out, "--tests", tests, "--coverage", cov], fakeEnv()));
  expect(run.result).toBe(0);
  const data = JSON.parse(readFileSync(out, "utf8"));
  expect(data.coverage.sets.map((r: any) => r.id)).toEqual(["base", "stdlib"]);
  expect(data.coverage).not.toHaveProperty("roots");
  expect(data.coverage.tests.totals.agree).toBe(6);
  expect(run.out.toString().split("\n").slice(1)).toEqual([
    "coverage: Base 44/60 statements lower; stdlib 3/9 statements lower, measured 2026-12-26 at cef8551ab",
    "coverage: stale, measured on Julia 1.14.0-rc1 (31c5bbd047); the reference is 1.14.0-rc2 (ca0c5c992f): regenerate it with tools/typescript/src/inventory.ts (#3292)",
    "julia tests: 6 of 12 programs agree (5 in the expected-pass set), 4 refused, measured 2026-12-25 at abc1234567", ""]);
  const refused = capturing(() => main([out, "--tests", tests], fakeEnv()));
  expect([refused.result, refused.err.toString()]).toEqual([1, "trajectory.ts: --tests sets the tests on the coverage map: give --coverage too\n"]);
  writeFileSync(cov, JSON.stringify({ ...covFile(), verne: undefined }));
  const env = { ...fakeEnv(), gh: () => { throw new Error("GitHub was asked"); } };
  expect(() => main([out, "--coverage", cov], env)).toThrow("coverage: no 'verne'");
});

test("stdlib reach: each stdlib package gets how far `using PKG` gets; the tests' totals count those that load (#3236)", () => {
  const tests = { ...testsFile(), stdlib_reach: [
    { pkg: "Dates", ran: 3, total: 40, stop: "R2500", at: "stdlib/Dates/src/types.jl:12", statement: "using Base.Ryu" },
    { pkg: "Base64", ran: 9, total: 9 },
    { pkg: "Zzz", ran: 0, total: 0, stop: "no module in its file" },
  ] };
  const v = view(tests);
  const dates = v.roots[1].groups.find((g: any) => g.name === "Dates");
  expect(dates.reach).toEqual({ ran: 3, total: 40, stop: "R2500", at: "stdlib/Dates/src/types.jl:12", statement: "using Base.Ryu" });
  expect(v.tests.reach).toEqual({ packages: 3, loads: 1, missing: ["Base64", "Zzz"] });
  expect(() => view({ ...testsFile(), stdlib_reach: [{ pkg: "Dates", ran: 5, total: 4 }] })).toThrow("isn't {pkg, ran, total}");
  expect(() => view({ ...testsFile(), stdlib_reach: {} })).toThrow("stdlib_reach isn't a list");
  expect(view().tests.reach).toBeUndefined();
});

test("libraries and sets: the corpus's packages name their own sets, a library in several; each set its unmeasured", () => {
  const pin = { version: "0.17.7", repo: "https://github.com/AlgebraicJulia/Catlab.jl.git", tree: "1".repeat(40), commit: "2".repeat(40) };
  const cov = {
    measured: "2026-12-30", verne: "v", julia: "j", julia_commit: "c", gaps: [],
    roots: { packages: { module: "Main", packages: { Catlab: "registry", Tables: "registry" }, not_measured: { Gone: "no src/ at the pin" },
      sets: { Catlab: ["algebraicjulia", "aj-core"], Tables: ["deps"], Gone: ["deps"] }, pins: { Catlab: pin } } },
    files: [["packages", "Catlab", "packages/Catlab/src/Catlab.jl", 4, 3, []], ["packages", "Tables", "packages/Tables/src/Tables.jl", 2, 2, []]],
  };
  const v = libraryView(coverageView(cov, "2026-12-31"));
  expect(v.sets.map((x: any) => [x.id, x.libraries, x.not_measured])).toEqual([
    ["algebraicjulia", 1, {}], ["aj-core", 1, {}], ["deps", 1, { Gone: "no src/ at the pin" }]]);
  expect(v.libraries.map((l: any) => [l.name, l.sets, l.module, l.pin ?? null])).toEqual([
    ["Catlab", ["algebraicjulia", "aj-core"], "Main", pin], ["Tables", ["deps"], "Main", null]]);
});
