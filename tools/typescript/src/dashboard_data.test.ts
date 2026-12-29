// Tests of tools/typescript/src/dashboard_data.ts (#2118): the status and category rules, card names
// and summaries, the --limit guards, and every file on a small made-up GitHub, with the bootstrap built
// or stopped. The port's PR compares the files with dashboard_data.py's on recorded answers.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { capturing } from "../lib/output.ts";
import { bootstrap, build, category, type Env, main, order, shortName, status, summary } from "./dashboard_data.ts";

let tmp = "";
beforeEach(() => { tmp = mkdtempSync(join(tmpdir(), "dashboard-data-test-")); });
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

test("an issue's status: closed is Done, then the first label that says, else Planned", () => {
  expect(status({ state: "CLOSED" }, ["status:blocked"])).toBe("Done");
  expect(status({ state: "OPEN" }, ["decision", "status:in-progress"])).toBe("In progress");
  expect(status({ state: "OPEN" }, ["decision"])).toBe("Needs your decision");
  expect(status({ state: "OPEN" }, [])).toBe("Planned");
});

test("a card's category, by the first rule that fits", () => {
  const c = (milestone: string, title: string, labels: string[] = []) => category({ milestone, title }, labels);
  expect(c("T1 Testing", "x", ["bug"])).toBe("Bugs");
  expect(c("T3 More", "x")).toBe("Testing");
  expect(c("T4 Tools", "x")).toBe("Tooling");
  expect(c("None", "The Horizon")).toBe("Infrastructure");
  expect(c("M5 Eval", "BigInt division")).toBe("Numbers");
  expect(c("M5 Eval", "BigIntegers")).toBe("Semantics");
  expect(c("M2 Parser", "x")).toBe("Syntax");
  expect(order("M5 Eval")).toBe(5);
  expect(order("T6 TypeScript tooling")).toBe(106);
  expect(order("S2 Stretch")).toBe(202);
});

test("a card's short name", () => {
  expect(shortName(96, "anything")).toBe("BigInt");
  expect(shortName(900, "T6: TypeScript tooling (the port)")).toBe("TypeScript tooling");
  expect(shortName(901, "tools: port trajectory.py (the console's data) to TypeScript")).toBe("tools");
  expect(shortName(902, "a very long title that keeps going, with more")).toBe("a very long title…");
});

test("an issue's summary: its first paragraph that says something, as plain words", () => {
  expect(summary("Part of #829.\n\n- [ ] a box\n\nThe **schedule** reads, in [TypeScript](u), `lib/schedule.ts`.\n\nMore.")).toBe("The schedule reads, in TypeScript, lib/schedule.ts.");
  expect(summary("#12 #13\n\nshort one")).toBe("");
  const long = Array.from({ length: 100 }, (_, i) => `wörd${i}`).join(" ");
  const s = summary(long);
  expect(s.endsWith("…")).toBe(true);
  expect([...s].length).toBeLessThanOrEqual(420);
  expect(s.slice(0, -1).endsWith("wörd")).toBe(false);
});

function env(over: Partial<Env> = {}, answers: Record<string, unknown> = {}): Env {
  const gh = (...args: string[]) => {
    const key = args.join(" ");
    for (const [k, v] of Object.entries(answers)) if (key.startsWith(k)) return v;
    if (key.includes("dependencies/blocked_by")) return [];
    throw new Error(`no answer for gh ${key}`);
  };
  const projectAnswer = { user: { projectsV2: { nodes: [{ id: "P", title: "Verne schedule", fields: { nodes: [
    { id: "R", name: "Rank" },
    { id: "I", name: "Iteration", configuration: { duration: 1, iterations: [{ id: "d2", title: "Day 2", startDate: "2026-12-28", duration: 1 }],
      completedIterations: [{ id: "d1", title: "Day 1", startDate: "2026-12-27", duration: 1 }, { id: "d0", title: "Day 0", startDate: "2026-12-26", duration: 1 }] } },
  ] } }] } } };
  const node = (n: number, it: string | null, rank: number) => ({ id: `i${n}`, rank: { number: rank }, iteration: it ? { title: it, iterationId: "x", startDate: "2026-12-27" } : null,
    content: { id: `I${n}`, number: n, title: `t${n}`, state: "OPEN", url: `u${n}`, labels: { nodes: [] } } });
  const itemsAnswer = { node: { items: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [node(2, "Day 1", 1), node(3, "Day 2", 2)] } } };
  let n = 0;
  return {
    gh, schedule: { graphql: () => [projectAnswer, itemsAnswer][n++] },
    now: () => Date.parse("2026-12-28T20:00:00Z"), today: () => "2026-12-28", zone: () => "PST",
    rattle: join(tmp, "rattle"), bootstrapPids: () => [], elapsed: () => 0, ...over,
  };
}

const ISSUES = [
  { number: 3, title: "T6: TypeScript tooling", state: "OPEN", labels: [{ name: "epic" }], milestone: { title: "T6 TypeScript tooling" }, url: "u3", body: "", issueType: null },
  { number: 2, title: "port the schedule reads", state: "OPEN", labels: [], milestone: { title: "T6 TypeScript tooling" }, url: "u2",
    body: "- [x] one\n- [ ] two\n- [X] three", issueType: { name: "Task" } },
  { number: 1, title: "done thing", state: "CLOSED", labels: [], milestone: { title: "T6 TypeScript tooling" }, url: "u1", body: "", issueType: null },
  { number: 39, title: "state", state: "OPEN", labels: [], milestone: null, url: "u39", body: "", issueType: { name: "Log" } },
];
const MILESTONES = [{ title: "T6 TypeScript tooling", description: "Python to TypeScript." }, { title: "M1 Lexer", description: null }];
const answers = (issues: unknown[] = ISSUES, prs: unknown[] = [{ state: "MERGED" }, { state: "OPEN" }, { state: "MERGED" }]) => ({
  "issue list": issues, "pr list": prs, "api repos/crutcher/verne/milestones": MILESTONES,
  "api repos/crutcher/verne/issues/3/dependencies/blocked_by": [{ number: 2, state: "open" }, { number: 1, state: "closed" }],
  "api repos/crutcher/verne/issues/2/dependencies/blocked_by": [{ number: 3, state: "open" }],
});

test("the files, on a small GitHub: ranks and iterations from the schedule, a milestone's tasks, the graph's progress, waits and depth", () => {
  const { files, line, boot } = build(env({}, answers()));
  expect(files["iterations.json"]).toEqual([
    { order: 0, title: "Day 1", start: "2026-12-27", end: "2026-12-27", duration: 1, current: false, open: 1 },
    { order: 1, title: "Day 2", start: "2026-12-28", end: "2026-12-28", duration: 1, current: true, open: 1 },
  ]);
  const issues = files["issues.json"] as any[];
  expect(issues.map(r => [r.number, r.status, r.kind, r.rank, r.iteration, r.category])).toEqual([
    [1, "Done", "Task", null, null, "Semantics"], [2, "Planned", "Task", 1, "Day 1", "Semantics"],
    [3, "Planned", "Epic", 2, "Day 2", "Semantics"], [39, "Planned", "Task", null, null, "Semantics"]]);
  const ms = files["milestones.json"] as any[];
  expect(ms.map(m => [m.code, m.name, m.tasks, m.done, m.phase, m.about])).toEqual([["M1", "Lexer", 0, 0, "Ahead", null], ["T6", "TypeScript tooling", 2, 1, "Active", "Python to TypeScript."]]);
  expect(files["areas.json"]).toEqual([{ key: "T6/Semantics", milestone: "T6 TypeScript tooling", code: "T6", area: "Semantics", tasks: 2,
    done: 1, in_progress: 0, in_review: 0, blocked: 0, decision: 0, not_started: 1 }]);
  const graph = files["graph.json"] as any[];
  // #2's checklist is 2 of 3 (67%); the epic #3 takes its milestone's share, 1 of 2. They wait on each
  // other, a loop: from #2, #3's link back counts for nothing (depth 0, kept), so #2 is 1.
  expect(graph.map(g => [g.number, g.done, g.total, g.percent, g.waits_on, g.depth, g.summary])).toEqual([
    [2, 2, 3, 67, "3", 1, ""], [3, 1, 2, 50, "2", 0, "Python to TypeScript."]]);
  expect(boot.state).toBe("Stopped");
  expect((files["facts.json"] as any[]).map(f => f.value).slice(5)).toEqual(["12:00 PST", "2", "1"].map((v, i) => (i === 0 ? expect.stringMatching(/^\d\d:\d\d PST$/) : v)));
  expect(line).toBe("Stopped 4 issues 2 milestones 2 open in the graph");
});

test("a list at gh's --limit, or a full page of milestones, stops the run", () => {
  const many = Array.from({ length: 5000 }, (_, i) => ({ ...ISSUES[2], number: i + 1 }));
  expect(() => build(env({}, answers(many)))).toThrow("5000 issues, at the --limit; raise it");
  const full = { ...answers(), "api repos/crutcher/verne/milestones": Array.from({ length: 100 }, (_, i) => ({ title: `M${i} x`, description: null })) };
  expect(() => build(env({}, full))).toThrow("100 milestones, a full page");
});

test("the bootstrap: built, stopped, and running in stage 1 with the guesses' ranges", () => {
  const e = env();
  expect(bootstrap(e)).toMatchObject({ state: "Stopped", remaining: "unknown" });
  mkdirSync(join(tmp, "rattle/rattle/build/rattle"), { recursive: true });
  expect(bootstrap(e)).toEqual({ state: "Built", stage: 5, remaining: "none", eta: "", elapsed: "", basis: "The compiler is built." });
  rmSync(join(tmp, "rattle/rattle/build/rattle"), { recursive: true });
  const running = bootstrap(env({ bootstrapPids: () => ["1", "2"], elapsed: p => (p === "1" ? 1800 : 600) }));
  expect(running).toMatchObject({ state: "Stage 1 of 5, building AnTT", stage: 0, remaining: "3.2 hours to 6.2 hours", elapsed: "30 minutes" });
});

test("main writes each file as Python's json.dump(indent=0) does, and prints the bootstrap", () => {
  const run = capturing(() => main([tmp], env({}, answers())));
  expect(run.result).toBe(0);
  expect(readFileSync(join(tmp, "areas.json"), "utf8")).toBe('[\n{\n"key": "T6/Semantics",\n"milestone": "T6 TypeScript tooling",\n"code": "T6",\n"area": "Semantics",\n"tasks": 2,\n"done": 1,\n"in_progress": 0,\n"in_review": 0,\n"blocked": 0,\n"decision": 0,\n"not_started": 1\n}\n]');
  expect(run.out.toString()).toContain('{\n "state": "Stopped",\n "stage": 0,');
  expect(capturing(() => main([], env())).result).toBe(2);
});
