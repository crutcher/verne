// Tests of tools/typescript/src/quiet.ts (#2818).
import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { filter, logName, main, strip, summaryLine } from "./quiet.ts";

const dir = mkdtempSync(join(tmpdir(), "quiet-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const BUILD = [
  "INFO: Analyzed target //crates/math/nat:nat (0 packages loaded).",
  "INFO: Found 1 target...",
  "error: the goal is open",
  "  --> crates/math/nat/src/lib.rt:726:1",
  "add_limbs  (lib.rt:726)",
  "    goal returns-goal, line 9",
  "    goal returns-goal, line 9",
  "    goal loop-i-preserved-goal, line 4",
  "Target //crates/math/nat:nat did NOT complete",
  "//crates/math/nat:tests      FAILED in 3.1s",
  "Executed 1 out of 2 tests: 1 fails locally.",
  "INFO: Build completed, 1 test FAILED, 3 total actions",
];

test("failures, goals, locations and totals are kept; progress is not; repeats once", () => {
  const s = filter(BUILD, 40);
  expect(s.kept).toEqual([
    "error: the goal is open",
    "  --> crates/math/nat/src/lib.rt:726:1",
    "    goal returns-goal, line 9",
    "    goal loop-i-preserved-goal, line 4",
    "Target //crates/math/nat:nat did NOT complete",
    "//crates/math/nat:tests      FAILED in 3.1s",
    "Executed 1 out of 2 tests: 1 fails locally.",
    "INFO: Build completed, 1 test FAILED, 3 total actions",
  ]);
  expect(s.goals).toBe(3);
  expect(s.total).toBe(12);
});

test("difftest's disagreements and presubmit's verdict are kept", () => {
  const s = filter(["case 1", "  f(1)", "    stream: x", "    driver: 2", "    julia:  3", "2000 cases: 1 differ", "The static checks passed. They are not a presubmit pass"], 40);
  expect(s.kept).toEqual(["    driver: 2", "    julia:  3", "The static checks passed. They are not a presubmit pass"]);
  expect(s.last).toBe("The static checks passed. They are not a presubmit pass");
});

test("the summary line: status, kept of total, goals, the last line unless printed, and the log", () => {
  const s = filter(BUILD, 2);
  expect(s.kept.length).toBe(2);
  expect(summaryLine(s, 1, 12.4, "build/quiet/x.log")).toBe(
    "quiet: exit 1 in 12 s; kept 8 of 12 lines; 6 not shown; 3 open goals; last: INFO: Build completed, 1 test FAILED, 3 total actions; log build/quiet/x.log",
  );
  expect(summaryLine(filter(["ok", "12 cases agree"], 40), 0, 1, "l")).toBe("quiet: exit 0 in 1 s; kept 0 of 2 lines; last: 12 cases agree; log l");
});

test("colours are removed, and a log's name is the time and the command's words", () => {
  expect(strip("\x1b[31mFAILED\x1b[0m\r")).toBe("FAILED");
  expect(logName(["bazel", "build", "//crates/math/nat"], new Date("2026-12-27T01:02:03.456Z"))).toBe("20261227T010203-bazel-build-nat.log");
});

test("it runs the command, keeps its whole output in the log, and exits with its status", async () => {
  const status = await main(["bash", "-c", "echo progress; echo 'error: broke' >&2; exit 3"], dir);
  expect(status).toBe(3);
  const logs = readdirSync(dir);
  expect(logs.length).toBe(1);
  expect(readFileSync(join(dir, logs[0] ?? ""), "utf8")).toContain("progress");
  expect(await main(["--keep"], dir)).toBe(2);
});
