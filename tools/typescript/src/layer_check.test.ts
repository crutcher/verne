// Tests of layer_check.ts (#3448): the steps for the crates touched, the choice of steps, the counts read
// from each step's output, the table, and the order the steps run in, with a fake runner.
import { expect, test } from "bun:test";
import { BINARY, chosen, counts, main, type Result, runAll, type Step, steps, table, withBinary } from "./layer_check.ts";

const dirs = new Map([["eval", "crates/verne/eval"], ["nat", "crates/math/nat"], ["ir", "crates/verne/ir"]]);
const all = steps(["eval", "ir"], dirs, ["eval", "nat"], 200);
const named = (n: string) => all.find((s) => s.name === n)!;

test("the steps for the crates touched: one bazel call, difftest only where there is one", () => {
  expect(all.map((s) => s.name)).toEqual(["bazel", "static", "difftest:eval", "binary_check", "julia_tests"]);
  expect(named("bazel").argv).toEqual(["bazel", "test", "//crates/verne/eval/...", "//crates/verne/ir/...",
    "//tests/conformance/...", "//tests/drivers/...", "//crates/verne/cli"]);
  expect(named("difftest:eval").argv.slice(0, 3)).toEqual(["tools/shell/probe.sh", "--mem", "1G"]);
  expect(named("difftest:eval").argv).toContain("--reuse");
  expect(named("difftest:eval").argv.join(" ")).toContain("--fuzz 200 --seed 1");
  expect(steps(["eval"], dirs, ["eval"], 500, false).find((s) => s.name === "difftest:eval")!.argv[0]).toBe("bun");
  expect(all.filter((s) => s.after === null).map((s) => s.name)).toEqual(["bazel", "static"]);
});

test("--only and --skip by name, or by a step's family", () => {
  const pick = (only: string[], skip: string[]) => all.filter((s) => chosen(s, only, skip)).map((s) => s.name);
  expect(pick([], ["difftest", "julia_tests"])).toEqual(["bazel", "static", "binary_check"]);
  expect(pick(["bazel", "difftest:eval"], [])).toEqual(["bazel", "difftest:eval"]);
  expect(pick(["difftest"], ["difftest:eval"])).toEqual([]);
});

test("the binary is built whenever a step runs it: in the bazel call, or alone, never with --skip bazel", () => {
  const pick = (only: string[], skip: string[]) => withBinary(all.filter((s) => chosen(s, only, skip)), skip);
  const bazel = (only: string[], skip: string[]) => pick(only, skip).find((s) => s.name === "bazel")?.argv;
  expect(bazel([], [])).toEqual(["bazel", "test", "--keep_going", "//crates/verne/eval/...", "//crates/verne/ir/...",
    "//tests/conformance/...", "//tests/drivers/...", "//crates/verne/cli", BINARY]);
  expect(bazel([], ["binary_check", "julia_tests"])).toEqual(named("bazel").argv);
  expect(bazel(["julia_tests"], [])).toEqual(["bazel", "build", "--keep_going", BINARY]);
  expect(pick(["binary_check"], []).map((s) => [s.name, s.after])).toEqual([["bazel", null], ["binary_check", "bazel"]]);
  expect(pick(["static"], []).map((s) => s.name)).toEqual(["static"]);
  expect(pick([], ["bazel"]).find((s) => s.name === "bazel")).toBeUndefined();
});

test("each step's key counts, read from its output", () => {
  expect(counts(named("bazel"), "INFO: x\n//a:t  PASSED in 1s\nExecuted 3 out of 12 tests: 12 tests pass.\n")).toBe("12 tests pass (3 of 12 run, the rest cached)");
  expect(counts(named("bazel"), "//a:t  FAILED in 2s\nExecuted 1 out of 2 tests: 1 test passes and 1 fails locally.\n"))
    .toBe("1 test passes and 1 fails locally (1 of 2 run, the rest cached); 1 failed");
  expect(counts(named("bazel"), "ERROR: /x/BUILD:3: compile failed\nERROR: Build did NOT complete successfully\n")).toBe("2 errors");
  expect(counts(named("static"), "warning: eval: f has a contract no ledger row cites\nThe static checks passed. They are not...\n"))
    .toBe("passed; 1 uncited contracts (warning)");
  expect(counts(named("static"), "== step\nerror: a refusal is unregistered or bare\n")).toBe("a refusal is unregistered or bare");
  expect(counts(named("difftest:eval"), "eval: 12 regressions and 200 generated cases (seed 1): 210 agree, 2 differ (5 of those agreeing refused)\n"))
    .toBe("agree 210, differ 2 (5 of those agreeing refused)");
  expect(counts(named("binary_check"), "x\n640 runs through the binary (2 passes: a, b), 0 differ\n")).toBe("runs 640, differ 0");
  expect(counts(named("julia_tests"), "agree\t2440\nknown\t29\n")).toBe("agree 2440, known 29");
  expect(counts(named("julia_tests"), "FAIL t/1: differs\nagree\t9\n")).toBe("agree 9; 1 FAIL");
  expect(counts(named("julia_tests"), "FAIL t/1: differs\nchecked 800 programs\n\n")).toBe("checked 800 programs");
});

const fake = (fail: string[], order: string[]) => async (s: Step, log: string): Promise<Result> => {
  order.push(s.name);
  return { step: s, status: fail.includes(s.name) ? "fail" : "pass", seconds: 1, counts: "", first: fail.includes(s.name) ? ["error: x"] : [], log };
};

test("bazel and static first; the rest after the build, skipped when it fails", async () => {
  const order: string[] = [];
  const ok = await runAll(all, "/d", 8, fake([], order));
  expect(order.slice(0, 2).sort()).toEqual(["bazel", "static"]);
  expect(order.slice(2)).toEqual(["difftest:eval", "binary_check", "julia_tests"]);
  expect(ok.map((r) => r.step.name)).toEqual(all.map((s) => s.name));
  expect(ok[2]!.log).toBe("/d/difftest_eval.log");
  const broken = await runAll(all, "/d", 8, fake(["bazel"], []));
  expect(broken.map((r) => r.status)).toEqual(["fail", "pass", "skip", "skip", "skip"]);
  expect(broken[3]!.counts).toBe("bazel failed");
  // Without a bazel step, the rest run.
  expect((await runAll(all.slice(1), "/d", 8, fake([], []))).every((r) => r.status === "pass")).toBe(true);
});

test("after the build, the difftests two at a time and the other steps all run at once (#3565)", async () => {
  const many = steps(["eval", "ir", "nat"], dirs, ["eval", "ir", "nat"], 200);
  let running = 0, most = 0;
  const slow = async (s: Step, log: string): Promise<Result> => {
    running++;
    most = Math.max(most, running);
    await Bun.sleep(s.name === "bazel" ? 1 : 20);
    running--;
    return { step: s, status: "pass", seconds: 1, counts: "", first: [], log };
  };
  const done = await runAll(many.filter((s) => s.name !== "static"), "/d", 8, slow);
  expect(done.map((r) => r.status).every((x) => x === "pass")).toBe(true);
  // Three difftests, two at a time, beside binary_check and julia_tests: four at once, never five.
  expect(most).toBe(4);
});

test("the table: a line per step, then each failure's first lines", () => {
  const r = (name: string, status: Result["status"], c: string, first: string[] = []): Result =>
    ({ step: named(name), status, seconds: 12.4, counts: c, first, log: `/d/${name}.log` });
  const t = table([r("bazel", "pass", "tests 3/3"), r("static", "fail", "exit 1", ["error: bad"]), r("julia_tests", "skip", "bazel failed")],
    "eval @ abc", 99.6, "/d");
  expect(t).toEqual([
    "layer_check eval @ abc: 1 FAIL in 100 s; logs /d",
    "  bazel        pass    12s  tests 3/3",
    "  static       fail    12s  exit 1",
    "  julia_tests  skip    12s  bazel failed",
    "-- static (/d/static.log):",
    "   error: bad",
  ]);
  expect(table([r("bazel", "pass", "")], "x", 1, "/d")[0]).toBe("layer_check x: all pass in 1 s; logs /d");
});

test("usage errors exit 2; --plan prints the commands and runs nothing", async () => {
  expect(await main([])).toBe(2);
  expect(await main(["--crates", "eval", "--bogus"])).toBe(2);
  expect(await main(["--crates", "no_such_crate", "--plan"])).toBe(2);
  let printed = "";
  expect(await main(["--crates", "eval", "--only", "bazel,static", "--plan"], (s) => { printed += s; }, () => null)).toBe(0);
  expect(printed.split("\n").filter(Boolean)).toEqual([
    "bazel: bazel test //crates/verne/eval/... //tests/conformance/... //tests/drivers/... //crates/verne/cli",
    "static: tools/shell/presubmit.sh --static",
  ]);
});
