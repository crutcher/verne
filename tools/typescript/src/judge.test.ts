// Tests of tools/typescript/src/judge.ts (#3448): the rules on real outputs' shapes, silence when they hold,
// the command line, the run state that `wait` reads, and the rule file's own well-formedness.
import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "../lib/toolkit.ts";
import { commandFor, judge, loadRules, main, quote, render, type Ruleset } from "./judge.ts";

const RULES = loadRules();
const dir = mkdtempSync(join(tmpdir(), "judge-test-"));
const runId = `judge-test-${process.pid}`;
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
  for (const ext of ["json", "log"]) rmSync(join(ROOT, "build", "judge", `${runId}.${ext}`), { force: true });
});

async function call(argv: string[]): Promise<[number, string]> {
  let s = "";
  const code = await main(argv, (t) => { s += t; });
  return [code, s];
}

test("every rule has one kind, a say and a next, and its regexes compile", () => {
  for (const [name, rs] of Object.entries(RULES)) {
    expect(rs.about.length).toBeGreaterThan(0);
    expect(rs.command.length).toBeGreaterThan(0);
    if (rs.done) new RegExp(rs.done);
    const ids = rs.rules.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of rs.rules) {
      const kinds = [r.forbid, r.require, r.count].filter((k) => k !== undefined);
      expect(kinds.length, `${name}/${r.id}`).toBe(1);
      for (const re of [...kinds, r.evidence].filter((k) => k !== undefined)) new RegExp(re!);
      expect(r.say && r.next, `${name}/${r.id}`).toBeTruthy();
    }
  }
});

test("worktree: a clean own branch is silent; main, conflicts and changes are each named", () => {
  const ok = "# branch.oid abc\n# branch.head crutcher/a469d9/judge\n# branch.upstream origin/x\n";
  expect(judge("worktree", RULES.worktree!, ok, 0)).toEqual([]);
  const bad = "# branch.head main\n1 .M N... 100644 100644 100644 a b src/x.rt\nu UU N... 1 2 3 4 a b c src/y.rt\n? notes.txt\n# in-progress rebase-merge\n";
  const vs = judge("worktree", RULES.worktree!, bad, 0);
  expect(vs.map((v) => v.rule)).toEqual(["worktree/on-main", "worktree/in-progress", "worktree/conflicts", "worktree/uncommitted", "worktree/untracked"]);
  expect(vs[3]!.evidence).toEqual(["1 .M N... 100644 100644 100644 a b src/x.rt"]);
});

test("pr: conflicts, in-batch and failed checks are violations; a clean handed-off PR is not", () => {
  const ok = "#3471 state OPEN\n#3471 mergeable MERGEABLE CLEAN\n#3471 label handoff\n";
  expect(judge("pr", RULES.pr!, ok, 0)).toEqual([]);
  const bad = "#1 state OPEN\n#1 mergeable CONFLICTING DIRTY\n#1 label in-batch\n#1 check build FAILURE\n#2 state CLOSED\n";
  expect(judge("pr", RULES.pr!, bad, 0).map((v) => v.rule)).toEqual(["pr/closed", "pr/conflicting", "pr/in-batch", "pr/check-failed"]);
});

test("count rules: over the limit is a violation, with the evidence lines and the total", () => {
  const out = "eval: `a` (src/a.rt) has a contract and no ledger row\neval: `b` (src/b.rt) has a contract and no ledger row\n2 contracts without a ledger row\n";
  const [v] = judge("ledger", RULES.ledger!, out, 0);
  expect(v!.n).toBe(2);
  expect(v!.evidence.length).toBe(2);
  expect(judge("ledger", RULES.ledger!, "0 contracts without a ledger row\n", 0)).toEqual([]);
  const diff = "eval: 1253 regressions and 1000 generated cases (seed 1): 2250 agree, 3 differ (121 of those agreeing refused)\n";
  expect(judge("difftest", RULES.difftest!, diff, 0).map((v) => `${v.rule} ${v.n}`)).toEqual(["difftest/differ 3"]);
  expect(judge("difftest", RULES.difftest!, diff.replace("3 differ", "0 differ"), 0)).toEqual([]);
  expect(judge("binary_check", RULES.binary_check!, "812 runs through the binary (2 passes: a, b), 0 differ\n", 0)).toEqual([]);
});

test("require: a missing verdict line is a violation", () => {
  expect(judge("difftest", RULES.difftest!, "building…\n", 0).map((v) => v.rule)).toEqual(["difftest/no-summary"]);
});

test("a nonzero exit no rule explains is a violation; with a rule, only the rule; a log has no exit", () => {
  const rs: Ruleset = { about: "t", command: "true", rules: [{ id: "boom", forbid: "^boom", say: "s", next: "n" }] };
  expect(judge("t", rs, "fine\nerror: no\n", 1).map((v) => [v.rule, v.evidence])).toEqual([["t/exit", ["error: no"]]]);
  expect(judge("t", rs, "boom\n", 1).map((v) => v.rule)).toEqual(["t/boom"]);
  expect(judge("t", rs, "fine\n", null)).toEqual([]);
});

test("render: empty when compliant; else a line per violation, its evidence, the log", () => {
  expect(render([], "x.log")).toBe("");
  const s = render([{ rule: "a/b", say: "bad", next: "fix", n: 2, evidence: ["l1"] }], "x.log");
  expect(s).toBe("✗ a/b: bad (2) → next: fix\n    l1\nlog: x.log\n");
});

test("commandFor quotes the arguments, in place of {args} or at the end", () => {
  expect(quote("//crates/x/...")).toBe("//crates/x/...");
  expect(quote("a b'c")).toBe(`'a b'\\''c'`);
  expect(commandFor({ about: "", command: "bazel {args}", rules: [] }, ["test", "//a/..."])).toBe("bazel test //a/...");
  expect(commandFor({ about: "", command: "x --check", rules: [] }, ["a b"])).toBe("x --check 'a b'");
});

test("a run judges a command, records its verdict, and wait prints it", async () => {
  const [code, out] = await call(["refusals", "--as", runId, "--", "bash", "-c", "echo 'error: site 9 unregistered'; exit 1"]);
  expect(code).toBe(1);
  expect(out).toContain("✗ refusals/error: the refusal registry doesn't match the code");
  expect(out).toContain("    error: site 9 unregistered");
  const [wcode, wout] = await call(["wait", runId, "--timeout", "1"]);
  expect([wcode, wout]).toEqual([1, out]);
  const [qcode, qout] = await call(["refusals", "--as", runId, "--", "true"]);
  expect([qcode, qout]).toEqual([0, ""]);
  expect(await call(["wait", runId])).toEqual([0, ""]);
  expect(readFileSync(join(ROOT, "build", "judge", `${runId}.log`), "utf8").endsWith("# exit 0\n")).toBe(true);
});

test("--log judges a file; --wait waits for the done line; usage errors exit 2", async () => {
  const f = join(dir, "static.log");
  writeFileSync(f, "== checks\nerror: Rattle is at x, and docs/TOOLCHAIN.md pins y\n1 contracts without a ledger row\n");
  const [code, out] = await call(["static", "--log", f, "--wait", "--timeout", "1"]);
  expect(code).toBe(1);
  expect(out.split("\n")[0]).toBe("✗ static/error: a static check failed → next: fix what it names; presubmit.sh's header lists each check's tool");
  writeFileSync(f, "still going\n");
  expect((await call(["static", "--log", f, "--wait", "--timeout", "0"]))[0]).toBe(3);
  expect((await call(["nosuch"]))[0]).toBe(2);
  expect((await call(["wait"]))[0]).toBe(2);
  expect((await call(["wait", "never-started-id"]))[0]).toBe(2);
});

test("layer_check: only failed steps and their first lines; an all-pass table is silent", () => {
  const rs = RULES.layer_check!;
  const pass = "layer_check eval @ abc: all pass in 300 s; logs build/layer_check/t\n  bazel   pass   200s  12 tests\n  static  pass    10s  0 ledger warnings\n";
  expect(judge("layer_check", rs, pass, 0)).toEqual([]);
  const fail = "layer_check eval @ abc: 1 FAIL in 90 s; logs build/layer_check/t\n  bazel         fail    80s  3 of 12 tests\n  difftest:eval skip     0s  bazel failed\n-- bazel (build/layer_check/t/bazel.log):\n   error: `x` is not in scope\n";
  const vs = judge("layer_check", rs, fail, 1);
  expect(vs.map((v) => v.rule)).toEqual(["layer_check/step-failed"]);
  expect(vs[0]!.evidence).toEqual(["  bazel         fail    80s  3 of 12 tests", "   error: `x` is not in scope"]);
  expect(new RegExp(rs.done!).test(fail.split("\n")[0]!)).toBe(true);
});

test("bazel: build and test get --keep_going, other commands don't", () => {
  const rs = RULES.bazel!;
  const sh = (args: string[]) => Bun.spawnSync(["bash", "-c", commandFor(rs, args).replace(/bazel "\$\{a\[@\]\}"$/, 'echo "${a[@]}"')]).stdout.toString().trim();
  expect(sh(["test", "//crates/verne/eval/..."])).toBe("test //crates/verne/eval/... --keep_going");
  expect(sh(["run", "//x:y.dev"])).toBe("run //x:y.dev");
});

test("--log --wait stops at any job's end line: a judged log's `# exit N`, quiet.sh's last line", async () => {
  const f = join(dir, "job.log");
  writeFileSync(f, "error: Rattle is at x, and docs/TOOLCHAIN.md pins y\n# exit 1\n");
  expect((await call(["difftest", "--log", f, "--wait", "--timeout", "1"]))[0]).toBe(1);
  writeFileSync(f, "1 agree, 0 differ\nquiet: exit 0 in 3 s, kept 1 of 9 lines\n");
  expect(await call(["julia_tests", "--log", f, "--wait", "--timeout", "1"])).toEqual([0, ""]);
});
