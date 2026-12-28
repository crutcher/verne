// Tests of tools/typescript/src/pool_report.ts (#1744), over small transcripts written here.
import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { batchOutcome, byPolicy, inputClassOf, programOf, classOf, clip, costOf, estimate, handedOff, hours, type Kind, kindOf, longestBelow, prKind, Reader, readKinds, readLedger, readRuns, render, renderCost, renderPolicies, report, roleOf, sharesOf, sourcesOf, sourceTotals, union, wholeKind } from "./pool_report.ts";

const T0 = Date.parse("2026-12-24T19:00:00Z") / 1000;
const at = (minutes: number) => new Date((T0 + minutes * 60) * 1000).toISOString();
const says = (minutes: number, tokens = 10) => JSON.stringify({ type: "assistant", timestamp: at(minutes), message: { usage: { output_tokens: tokens, cache_read_input_tokens: 1000 }, content: [{ type: "text", text: "." }] } });
const asks = (minutes: number, text: string) => JSON.stringify({ type: "user", timestamp: at(minutes), message: { content: text } });
const calls = (minutes: number, id: string, command: string, background = false) =>
  JSON.stringify({ type: "assistant", timestamp: at(minutes), message: { content: [{ type: "tool_use", id, name: "Bash", input: { command, run_in_background: background } }] } });
const gives = (minutes: number, id: string, content: string) => JSON.stringify({ type: "user", timestamp: at(minutes), message: { content: [{ type: "tool_result", tool_use_id: id, content }] } });

const dir = mkdtempSync(join(tmpdir(), "pool-report-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const log = join(dir, "p1.log");
const failing = join(dir, "p2.log");
writeFileSync(log, "== The tests pass\nPresubmit passed for abc.\nexit 0\n");
writeFileSync(failing, "== Everything builds, and every proof checks\nerror: the name `f` is already taken\nexit 1\n");
const agents = join(dir, "sess", "subagents");
mkdirSync(agents, { recursive: true });
// The main session: 10 minutes at work, a 40-minute wait, then 4 minutes; and a sidechain record, left out.
writeFileSync(join(dir, "sess.jsonl"), [says(0), says(5), says(10), says(50), says(54), JSON.stringify({ type: "assistant", isSidechain: true, timestamp: at(200), message: {} })].join("\n") + "\n");
// A feature agent in pool-05: 60 minutes, 30 of them in one Bazel call, which waited at the gate.
writeFileSync(join(agents, "agent-aaa.meta.json"), JSON.stringify({ description: "#100 unions of tuples" }));
writeFileSync(
  join(agents, "agent-aaa.jsonl"),
  [
    asks(0, "Do #100. Then see #200."),
    calls(1, "t1", "cd /r/.claude/worktrees/pool-05 && bazel test //crates/verne/types:all"),
    gives(31, "t1", "waiting for a slot\nERROR: Build did NOT complete successfully"),
    calls(32, "t2", "cd /r/.claude/worktrees/pool-05 && bazel run //crates/verne/types:types.dev"),
    gives(33, "t2", "ok"),
    calls(34, "t3", "cd /r/.claude/worktrees/pool-05 && git rebase origin/main"),
    gives(35, "t3", "CONFLICT (content): Merge conflict in tools/README.md\nCONFLICT (content): Merge conflict in a/PROOFS.md"),
    says(60, 500),
  ].join("\n") + "\n",
);
// A merge agent: two batch presubmits to logs, and a wait of two hours that isn't work.
writeFileSync(join(agents, "agent-bbb.meta.json"), JSON.stringify({ description: "Merge coordinator" }));
writeFileSync(
  join(agents, "agent-bbb.jsonl"),
  [
    asks(30, "Merge the Handoff PRs."),
    calls(31, "u1", `cd /r && L=${log}; (tools/shell/presubmit_snapshot.sh abc > $L 2>&1; echo "exit $?" >> $L) &`),
    gives(32, "u1", "started"),
    calls(40, "u2", `(tools/shell/presubmit_snapshot.sh def > ${failing} 2>&1) &`),
    gives(41, "u2", "started"),
    calls(42, "u3", `tail -3 ${log}; sleep 240`),
    gives(46, "u3", "exit 0"),
    says(166),
    says(170),
  ].join("\n") + "\n",
);
// An agent with no issue and no Kind.
writeFileSync(join(agents, "agent-ccc.meta.json"), JSON.stringify({ description: "Survey of something" }));
writeFileSync(join(agents, "agent-ccc.jsonl"), [asks(100, "Look around."), says(112)].join("\n") + "\n");
// An old transcript, last written before the window: not read.
writeFileSync(join(agents, "agent-old.jsonl"), asks(-9000, "Old.") + "\n");
utimesSync(join(agents, "agent-old.jsonl"), T0 - 90000, T0 - 90000);

const kinds = new Map<number, Kind>([[100, "Feature"], [200, "Meta"], [300, "Introspection"]]);

test("a Bash command's class is the first that matches", () => {
  expect(classOf("cd x && tools/shell/presubmit.sh --static")).toBe("presubmit");
  expect(classOf("bazel test //a:b 2>&1 | tail")).toBe("bazel");
  expect(classOf("gh pr view 1")).toBe("gh");
  expect(classOf("python3 tools/python/schedule.py claim 1")).toBe("schedule");
  expect(classOf("sleep 120")).toBe("sleep");
  expect(classOf("ls")).toBe("other");
});

test("spans: clipped to the window, merged where they overlap, and the longest quiet stretch", () => {
  expect(clip([[0, 10], [20, 30], [40, 50]], 5, 25)).toEqual([[5, 10], [20, 25]]);
  expect(union([[0, 10], [5, 20], [30, 40]])).toEqual([[0, 20], [30, 40]]);
  expect(hours([[0, 3600], [7200, 9000]])).toBe(1.5);
  // Two agents; fewer than 2 run before 5, from 10 to 20, and after 30.
  expect(longestBelow([[[0, 10], [20, 30]], [[5, 30]]], 2, 0, 33)).toEqual([10, 20]);
  expect(longestBelow([], 1, 0, 100)).toEqual([0, 100]);
  expect(longestBelow([[[0, 100]]], 1, 0, 100)).toBeNull();
});

test("a run: active time leaves out long gaps; calls are timed and classed; its issues and worktree", async () => {
  const runs = await readRuns(dir, T0);
  expect(runs.map((r) => r.id).sort()).toEqual(["aaa", "bbb", "ccc", "sess"]);
  const main = runs.find((r) => r.main)!;
  expect(hours(main.spans)).toBeCloseTo(14 / 60);
  const a = runs.find((r) => r.id === "aaa")!;
  expect(hours(a.spans)).toBeCloseTo(1);
  expect([a.issues, a.worktree, a.tools]).toEqual([[100, 200], "pool-05", 3]);
  expect(a.calls.map((c) => [c.cls, c.dur, c.dev, c.signals])).toEqual([
    ["bazel", 1800, false, ["failed build", "gate wait"]],
    ["bazel", 60, true, []],
    ["rebase", 60, false, ["conflict"]],
  ]);
  expect(a.conflicts).toEqual(["tools/README.md", "a/PROOFS.md"]);
  const b = runs.find((r) => r.id === "bbb")!;
  // 16 minutes, a wait of two hours left out, then 4.
  expect(hours(b.spans)).toBeCloseTo(20 / 60);
  // The command that only reads a log starts no batch.
  expect(b.batchLogs.map((x) => x.path)).toEqual([log, failing]);
});

test("a run's Kind as one task: assigned, meta for integration and main sessions, its first issue's, else none", () => {
  const run = (description: string, issues: number[], main = false) => ({ ...new Reader("x", main, description).finish(1), issues });
  expect(kindOf(run("#100 a feature", [100, 200]), kinds, [])).toBe("Feature");
  expect(kindOf(run("#999 unknown", [999, 200]), kinds, [])).toBe("Meta");
  expect(kindOf(run("Merge coordinator", []), kinds, [])).toBe("Meta");
  expect(kindOf(run("Survey", []), kinds, [])).toBeNull();
  expect(kindOf(run("Survey", []), kinds, [[/^Survey/, "Introspection"]])).toBe("Introspection");
  expect(kindOf(run("", [100], true), kinds, [])).toBe("Meta");
  // The merge coordinator's brief names the feature issues in its queue; its time is meta all the same.
  expect(kindOf(run("Merge coordinator", [100]), kinds, [])).toBe("Meta");
  expect(wholeKind(run("#100 a feature", [100]), [])).toBeNull();
});

test("a run's hours by Kind are by task: cut at each coordinator message, shared among the issues it assigns", () => {
  const reader = new Reader("x", false, "#100 a feature");
  const lines = [
    asks(0, "Follow the brief. Do #100."),
    says(60),
    // The reply to the last report names #100; the work assigned comes after "Next".
    asks(60, "The coordinator sent a message while you were working:\nCoordinator here. Good work on #100. Next, in pool-05: #200 and #100."),
    says(120),
    // A summary of the conversation quotes the coordinator and starts no task.
    asks(121, "This session is being continued from a previous conversation. Coordinator here. Next: #100."),
    gives(125, "none", "a tool's result is no task"),
    says(150),
    // No issue named: the task continues the one before it.
    asks(150, "The coordinator sent a message while you were working:\nCoordinator here. Next, continue the ports."),
    says(180),
    asks(180, "Coordinator here. Next, a planning pass over #100."),
    says(210),
    asks(210, "Coordinator here. Next, #999, which the project doesn't hold, and #200."),
    says(240),
  ];
  for (const line of lines) reader.line(line);
  const run = reader.finish(3600);
  expect(run.tasks.map((k) => [(k.t - T0) / 60, k.issues])).toEqual([[0, [100]], [60, [200, 100]], [150, []], [180, [100]], [210, [999, 200]]]);
  // #100 is Feature, #200 Meta. Hours: 1 F; 1.5 half each; 0.5 half each (continued); 0.5 F; 0.5 M.
  expect(sharesOf(run, run.spans, kinds, [])).toEqual({ Introspection: 0, Meta: 1.5, Feature: 2.5, none: 0 });
  // `--assign` on a task's message gives that task a Kind; on the description, the whole run.
  expect(sharesOf(run, run.spans, kinds, [[/planning pass/, "Introspection"]])).toEqual({ Introspection: 0.5, Meta: 1.5, Feature: 2, none: 0 });
  expect(sharesOf(run, run.spans, kinds, [[/^#100/, "Meta"]])).toEqual({ Introspection: 0, Meta: 4, Feature: 0, none: 0 });
  // Only the window's part of each task counts.
  expect(sharesOf(run, clip(run.spans, T0 + 30 * 60, T0 + 90 * 60), kinds, [])).toEqual({ Introspection: 0, Meta: 0.25, Feature: 0.75, none: 0 });
  // A first task with no issue takes the run's first issue with a Kind; with none, its time has no Kind.
  const bare = (description: string) => {
    const r = new Reader("y", false, description);
    for (const line of [asks(0, "Look around."), says(30), asks(30, "Coordinator here. Next, #200."), says(60)]) r.line(line);
    return r.finish(2700);
  };
  expect(sharesOf(bare("Survey for #100"), bare("").spans, kinds, [])).toEqual({ Introspection: 0, Meta: 0.5, Feature: 0.5, none: 0 });
  expect(sharesOf(bare("Survey"), bare("").spans, kinds, [])).toEqual({ Introspection: 0, Meta: 0.5, Feature: 0, none: 0.5 });
});

test("a PR's Kind: its issues', else its title's prefix", () => {
  const pr = (title: string, issues: number[] = []) => ({ number: 1, title, mergedAt: at(0), lines: 1, issues, handoffAt: null });
  expect(prKind(pr("types: x (#100)"), kinds)).toBe("Feature");
  expect(prKind(pr("tools: x", [100]), kinds)).toBe("Feature");
  expect(prKind(pr("tools: x"), kinds)).toBe("Meta");
  expect(prKind(pr("eval: x"), kinds)).toBe("Feature");
  expect(prKind(pr("docs: the audit of 12-25"), kinds)).toBe("Introspection");
  expect(prKind(pr("misc"), kinds)).toBeNull();
});

test("kinds read from the project's item list, or from a map", () => {
  expect(readKinds(JSON.stringify({ items: [{ content: { number: 5 }, kind: "Meta" }, { content: { number: 6 } }, { content: {}, kind: "Meta" }] }))).toEqual(new Map([[5, "Meta"]]));
  expect(readKinds('{"7": "Feature", "8": "Other"}')).toEqual(new Map([[7, "Feature"]]));
});

test("a batch's outcome from its log", () => {
  expect(batchOutcome("== A\nPresubmit passed for abc.\n")).toEqual({ passed: true, step: "", error: "" });
  expect(batchOutcome("== A\n== B\nerror: bad\nexit 1\n")).toEqual({ passed: false, step: "B", error: "error: bad" });
  expect(batchOutcome("== A\nFAILED test\nexit 1\n")).toEqual({ passed: false, step: "A", error: "" });
  expect(batchOutcome("== A\nexit 0\n== B\nstill going\n")).toMatchObject({ passed: null, step: "B" });
});

test("the report: the split, the pool, tool time, integration, hand-offs and batches", async () => {
  const runs = await readRuns(dir, T0);
  const prs = [
    { number: 1, title: "types: unions (#100)", mergedAt: at(60), lines: 300, issues: [100], handoffAt: at(30) },
    { number: 2, title: "tools: a tool", mergedAt: at(90), lines: 100, issues: [], handoffAt: at(0) },
    { number: 3, title: "eval: later", mergedAt: at(900), lines: 999, issues: [], handoffAt: null },
  ];
  const logs = new Map([[log, "Presubmit passed for abc.\n"], [failing, "== Everything builds\nerror: the name `f` is already taken\n"]]);
  const r = report(runs, T0, T0 + 3 * 3600, kinds, [], prs, null, 2, logs);
  expect([r.agentRuns, r.unassigned.map((u) => u.description)]).toEqual([3, ["Survey of something"]]);
  // aaa's hour is one task that assigns #100 (Feature) and #200 (Meta): half each. Meta also has bbb's
  // 20 minutes and the main session's 14. No Kind: ccc's 12.
  expect(r.time.Feature).toBeCloseTo(0.5);
  expect(r.time.Meta).toBeCloseTo(64 / 60);
  expect(r.time.none).toBeCloseTo(0.2);
  expect([r.coordinator, r.integration].map((x) => Math.round(x * 60))).toEqual([14, 20]);
  expect(r.prs).toMatchObject({ merged: 2, count: { Feature: 1, Meta: 1 }, lines: { Feature: 300, Meta: 100 }, handoff: { prs: 2, longest: 1.5 } });
  expect(r.pool.worktrees.map((w) => [w.name, Math.round(w.hours * 60)])).toEqual([["(none)", 32], ["pool-05", 60]]);
  expect([r.pool.size, Math.round(r.pool.busy), r.pool.capacity]).toEqual([1, 1, 3]);
  // Fewer than 2 agents from minute 46, when the merge agent starts its wait, to the window's end.
  expect(r.pool.quiet).toEqual([T0 + 46 * 60, T0 + 3 * 3600]);
  expect(r.classes.find((c) => c.name === "bazel")).toMatchObject({ calls: 2, long: 1 });
  expect(r.classes.find((c) => c.name === "presubmit")).toMatchObject({ calls: 2 });
  expect(r.dev.calls).toBe(1);
  expect(r.signals.find((s) => s.name === "gate wait")).toMatchObject({ calls: 1, hours: 0.5 });
  expect(r.conflicts).toEqual([{ path: "a/PROOFS.md", n: 1 }, { path: "tools/README.md", n: 1 }]);
  expect(r.batches.map((b) => b.passed)).toEqual([true, false]);
  const text = render(r, true);
  expect(text).toContain("**By time: 0 : 68 : 32.**");
  expect(text).toContain("| Time, agent-hours (1.6) | 0.0 (0%) | 1.1 (68%) | 0.5 (32%) | 0.2 |");
  expect(text).toContain("- Survey of something (0.2 h)");
  expect(text).toContain("2 started; of the 2 whose log gives an outcome, 1 failed (50%).");
  expect(text).toContain("| `p2.log` | Everything builds | error: the name `f` is already taken |");
  expect(text).toContain("| #100 unions of tuples | 1 | Meta 0.5, Feature 0.5 | pool-05 | 1.0 | 3 | 500 |");
  // A log from a `--batch-logs` directory counts once, though a transcript names it too.
  expect(report(runs, T0, T0 + 3 * 3600, kinds, [], prs, null, 2, logs, [failing, join(dir, "p3.log")]).batches.map((b) => b.passed)).toEqual([true, false, null]);
  // A narrower window takes only what falls in it.
  const half = report(runs, T0, T0 + 1800, kinds, [], null, 4, 2, logs);
  expect([half.agentRuns, half.prs, half.pool.capacity, half.batches.length]).toEqual([1, null, 2, 0]);
  expect(half.time.Feature).toBeCloseTo(0.25);
});

test("cost (#3412): usage once per API message, tool calls, layers handed off and landed, by role and by task", () => {
  // One API message written as two records (text, then a tool call), each repeating its usage.
  const msg = (minutes: number, id: string, content: any[], usage: any) => JSON.stringify({ type: "assistant", timestamp: at(minutes), message: { id, usage, content } });
  const u = (out: number) => ({ input_tokens: 1, output_tokens: out, cache_read_input_tokens: 1000, cache_creation_input_tokens: 100 });
  const r = new Reader("c", false, "#100 a feature");
  for (const line of [
    asks(0, "Follow the brief. Do #100."),
    msg(1, "m1", [{ type: "text", text: "." }], u(5)),
    msg(1, "m1", [{ type: "tool_use", id: "t1", name: "Bash", input: { command: "tools/shell/handoff.sh --agent a469d9 3001 3002" } }], u(9)),
    gives(2, "t1", "handed off"),
    asks(10, "Coordinator here. Next, #200."),
    msg(11, "m2", [{ type: "tool_use", id: "t2", name: "Bash", input: { command: "tools/shell/handoff.sh --agent a469d9 3003" } }], u(20)),
    gives(12, "t2", "Exit code 1\nrefused"),
  ]) r.line(line);
  const run = r.finish(3600);
  // m1 counts once, with its last record's usage: 1 + 9 + 1000 + 100; m2 1 + 20 + 1000 + 100.
  expect(run.tokens).toEqual({ input: 2, output: 29, cacheRead: 2000, cacheWrite: 200 });
  expect(run.final).toBe(1121);
  expect(run.tools).toBe(2);
  // The refused hand-off hands nothing off.
  expect(run.handoffs.map((h) => h.pr)).toEqual([3001, 3002]);
  const prs = [{ number: 3001, title: "x", mergedAt: at(30), lines: 1, issues: [], handoffAt: null }];
  const cost = costOf([run], [run], T0, T0 + 3600, prs, [], readLedger("# a comment\n2026-12-28\tfeature(pool-01)\t#100\t1121\t2\t600\t2\tnotes\n"));
  expect(cost.roles).toEqual([{ role: "feature", runs: 1, hours: hours(run.spans), spend: 2231, output: 29, tools: 2, handedOff: 2, landed: 1,
    spendPerLanded: 2231, toolsPerLanded: 2, spendPerHandedOff: 1115.5, spendPerMerged: 2231 }]);
  expect(cost.merged).toBe(1);
  expect(cost.ledger![0]).toMatchObject({ run: "c", roleByTool: "feature", spend: 2231, toolsSeen: 2, handedOff: 2 });
  expect(costOf([run], [run], T0, T0 + 3600, null, [], null).roles[0]!.landed).toBeNull();
  // A run resumed since its notification: matched by its tool calls instead.
  expect(costOf([run], [run], T0, T0 + 3600, prs, [], readLedger("2026-12-28\tfeature\t#100\t999\t1\t600\t2\n")).ledger![0]!.run).toBe("c");
  expect(costOf([run], [run], T0, T0 + 3600, prs, [], readLedger("2026-12-28\tfeature\t#100\t999\t9\t600\t2\n")).ledger![0]!.run).toBeNull();
  const lines = renderCost(cost).join("\n");
  expect(lines).toContain("| feature | 1 |");
  expect(lines).toContain("| #100 | feature(pool-01) | feature | 1121 |");
});

test("a hand-off's PRs, and a run's role", () => {
  expect(handedOff("tools/shell/handoff.sh --agent a469d9 3420 #3422 && echo", "")).toEqual([3420, 3422]);
  expect(handedOff("tools/shell/handoff.sh --agent a469d9 3420", "Exit code 75\nrate limit")).toEqual([3420]);
  expect(handedOff("git status", "")).toEqual([]);
  const run = (description: string, brief = "", main = false) => {
    const r = new Reader("x", main, description);
    r.line(asks(0, brief || "Do the work."));
    return r.finish(1);
  };
  expect(roleOf(run("", "", true))).toBe("coordinator");
  expect(roleOf(run("merge lane 2"))).toBe("lane");
  expect(roleOf(run("Merge coordinator"))).toBe("lane");
  expect(roleOf(run("#2872 world age", "REWORK T2 critical path: #2872"))).toBe("rework");
  expect(roleOf(run("Tooling: planner"))).toBe("meta");
  expect(roleOf(run("#100 unions of tuples"))).toBe("feature");
  expect(roleOf(run("#100 unions of tuples"), [[/unions/, "meta"]])).toBe("meta");
});

test("spend by source (#3412 (d)): each piece's tokens times the calls that read it, until a compaction", () => {
  // Calls at 1, 3 and 5 minutes, a compaction at 4: the brief (10 tokens) is read by the calls at 1 and 3;
  // the bazel result (8 tokens) at 2 by the call at 3; the Read result after the compaction by 5; the
  // call at 1's text by itself and the call at 3.
  const call = (t: number) => ({ t, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
  expect(sourcesOf(
    [{ t: 0, source: "brief", size: 10 }, { t: 1, source: "output: text", size: 3 }, { t: 2, source: "bash:bazel", size: 8 }, { t: 4.5, source: "Read", size: 4 }],
    [call(1), call(3), call(5)], [4])).toEqual({ brief: 20, "output: text": 6, "bash:bazel": 8, Read: 4 });
  expect(estimate("x".repeat(9))).toBe(3);
  // From a transcript: the brief, a message, a layer_check result, another tool, and a compaction summary.
  const msg = (minutes: number, id: string, content: any[], out = 1) => JSON.stringify({ type: "assistant", timestamp: at(minutes), message: { id, usage: { output_tokens: out }, content } });
  const r = new Reader("s", false, "#100 tools");
  for (const line of [
    asks(0, "x".repeat(400)),
    msg(1, "m1", [{ type: "tool_use", id: "t1", name: "Bash", input: { command: "tools/shell/layer_check.sh --crates eval" } }]),
    gives(2, "t1", "y".repeat(80)),
    msg(3, "m2", [{ type: "tool_use", id: "t2", name: "mcp__x__read", input: {} }]),
    gives(4, "t2", "z".repeat(40)),
    asks(5, "This session is being continued from a previous conversation. Summary."),
    msg(6, "m3", [{ type: "text", text: "." }]),
  ]) r.line(line);
  const run = r.finish(3600);
  // The tool inputs: m1's read by m1 and m2, m2's by m2; m3's text by m3.
  const input = (x: object) => estimate(JSON.stringify(x));
  expect(run.sources).toEqual({ brief: 200, "bash:layer_check": 20, mcp: 0, "compaction summary": 18,
    "output: tool input (command)": 2 * input({ command: "tools/shell/layer_check.sh --crates eval" }), "output: tool input (mcp)": input({}), "output: text": 1 });
  expect(classOf("tools/shell/quiet.sh bazel test //x")).toBe("quiet");
  const bash = (command: string) => inputClassOf("Bash", { command });
  expect(bash("cd /w && python3 - <<'EOF'\ns = s.replace('a', 'b')\nEOF")).toBe("edit script");
  expect(bash("cat > /w/a.ts <<'EOF'\nx\nEOF")).toBe("heredoc write");
  expect(bash("git commit -q -F - <<'EOF'\nmsg\nEOF")).toBe("commit message");
  expect(bash("gh issue comment 1 --body-file - <<'EOF'\nx\nEOF")).toBe("gh text");
  expect(bash("sed -i 's/a/b/' f")).toBe("sed -i");
  expect(bash("git status")).toBe("command");
  expect(inputClassOf("Write", {})).toBe("Write");
  expect(inputClassOf("Read", {})).toBe("other");
  expect(programOf("cd /w && FOO=1 bun tools/typescript/src/where.ts x")).toBe("where.ts");
  expect(programOf("sed -n 1,9p a.ts")).toBe("sed");
  expect(programOf("python3 -I tools/python/lemmas.py q")).toBe("lemmas.py");
  const all = Object.values(run.sources).reduce((a, v) => a + v, 0);
  expect(sourceTotals([run, { ...run, main: true }])[0]).toEqual({ source: "brief", weight: 200, share: 200 / all });
});

test("by policy (#3448): the brief's policy line, else the handoff's; tokens per layer and the runs' spread", () => {
  const u = (minutes: number, spent: number) => ({ t: T0 + minutes * 60, input: spent, output: 0, cacheRead: 0, cacheWrite: 0 });
  const run = (id: string, policy: string | null, spent: number, prs: number[]) => {
    const r = new Reader(id, false, "").finish(3600);
    return { ...r, policy, usage: [u(1, spent)], toolTimes: [T0 + 60, T0 + 120], handoffs: prs.map((pr) => ({ t: T0 + 600, pr })) };
  };
  const runs = [run("a", "c1", 100, [1, 2]), run("b", "c1", 300, [3]), run("c", "c1", 50, []), run("d", null, 70, [4]), { ...run("m", "c1", 999, [5]), main: true }];
  const prs = [1, 2, 3, 4].map((number) => ({ number, title: "x", mergedAt: at(30), lines: 1, issues: [], handoffAt: null }));
  const got = byPolicy(runs, T0, T0 + 3600, prs);
  expect(got.map((p) => p.policy)).toEqual(["(none)", "c1"]);
  expect(got[1]).toEqual({ policy: "c1", runs: 3, landing: 2, layers: 3, landedBy: "merged", spend: 450, perLayer: 150, toolsPerLayer: 2, min: 50, median: 50, max: 300 });
  // Offline, a layer is one handed off; a PR not merged isn't landed online.
  expect(byPolicy(runs, T0, T0 + 3600, prs.slice(0, 1))[1]).toMatchObject({ layers: 1, landing: 1, perLayer: 450 });
  expect(byPolicy(runs, T0, T0 + 3600, null)[1]).toMatchObject({ landedBy: "handed off", layers: 3 });
  const lines = renderPolicies({ policies: got, sources: [{ source: "brief", weight: 2e6, share: 0.5 }] }).join("\n");
  expect(lines).toContain("| c1 | 3 | 2 | 3 | 0.0 | 0.0 | 2 | 0.0 / 0.0 / 0.0 |");
  expect(lines).toContain("| brief | 2.0 | 50% |");
  // The policy from a transcript: the brief's line wins over a handoff's.
  const read = (lines: string[]) => { const r = new Reader("p", false, ""); for (const l of lines) r.line(l); return r.finish(3600); };
  expect(read([asks(0, "Task.\npolicy: c2 (role feature, trial)\n- x"), calls(1, "h", "VERNE_POLICY=c3 tools/shell/handoff.sh 9"), gives(2, "h", "ok")]).policy).toBe("c2");
  expect(read([asks(0, "Task."), calls(1, "h", "cd /w && VERNE_POLICY=c3 tools/shell/handoff.sh 9"), gives(2, "h", "ok")]).policy).toBe("c3");
  // A command that only names handoff.sh (a usage line in a script's text) records no policy.
  expect(read([asks(0, "Task."), calls(1, "h", "python3 - <<'EOF'\nx = 'handoff.sh [--agent REF] [--policy ID] [--yes] PR'\nEOF"), gives(2, "h", "ok")]).policy).toBeNull();
  expect(read([asks(0, "Task."), calls(1, "h", "tools/shell/handoff.sh --policy c3 --agent a 9"), gives(2, "h", "ok")]).policy).toBe("c3");
  expect(handedOff("tools/shell/handoff.sh --policy 7 --agent a 9", "")).toEqual([9]);
  expect(read([asks(0, "Task.")]).policy).toBeNull();
});
