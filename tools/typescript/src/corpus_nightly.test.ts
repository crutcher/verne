// Tests of tools/typescript/src/corpus_nightly.ts (#4028; it was inventory_refresh.ts, #3292): the
// command line, the commit message, a dry run on a scratch repository, and the merge queue's trigger.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { changesReference, spawnRunner } from "../lib/merge_queue.ts";
import { BRANCH, headline, main, message, parseArgs } from "./corpus_nightly.ts";

let tmp = "";
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "corpus-nightly-test-"));
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

const git = (...args: string[]) => {
  const done = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "init.defaultBranch=main", ...args], { cwd: tmp, encoding: "utf8" });
  if (done.status !== 0) throw new Error(done.stderr);
  return done.stdout.trim();
};

/** A repository whose reference is REF and whose export is on Julia HAVE; returns the commit. */
function repo(ref: string, have: string): string {
  mkdirSync(join(tmp, "tools"), { recursive: true });
  mkdirSync(join(tmp, "docs/design"), { recursive: true });
  writeFileSync(join(tmp, "tools/reference_julia"), `${ref}\n`);
  writeFileSync(join(tmp, "docs/design/inventory-coverage.json"), `{"measured": "2026-12-28", "verne": "abc", "julia": "${have}", "roots": {}},\n"gaps": [],\n"files": []}\n`);
  if (spawnSync("git", ["rev-parse"], { cwd: tmp }).status !== 0) git("init", "-q");
  git("add", ".");
  git("commit", "-qm", `${ref} ${have}`);
  return git("rev-parse", "HEAD");
}

test("the headline of an analyze page, and the message", () => {
  expect(headline("# base\n- files 1\n")).toBe("(no statements line)");
  expect(headline("# base\n- files 200\n- statements 14,341, lower 10,647 (74%), stopped 3,694\n")).toBe("- statements 14,341, lower 10,647 (74%), stopped 3,694");
  const m = message("076575fb5", "1.14.0-rc2", [{ root: "base", headline: "- statements 2, lower 1 (50%), stopped 1", seconds: 95 }]);
  expect(m.subject).toBe("docs: the corpus map measured again at 076575fb5, under Julia 1.14.0-rc2 (#4028)");
  expect(m.body).toContain("\n- base: statements 2, lower 1 (50%), stopped 1 (95 s)\n");
});

test("the command line", () => {
  expect(parseArgs([])).toEqual({ base: "origin/main", branch: BRANCH, dryRun: false });
  expect(parseArgs(["--base", "HEAD", "--branch", "b", "--dry-run"])).toEqual({ base: "HEAD", branch: "b", dryRun: true });
  expect(() => parseArgs(["--force"])).toThrow("unknown argument: --force");
  expect(() => parseArgs(["--base"])).toThrow("--base needs a value");
  expect(() => parseArgs(["--nope"])).toThrow("unknown argument: --nope");
  expect(main(["--nope"], tmp)).toBe(2);
});

test("every night measures, whatever the export's Julia; a dry run changes nothing", () => {
  const same = repo("1.14.0-rc2", "1.14.0-rc2");
  expect(main(["--base", same, "--dry-run"], tmp)).toBe(0);
  const behind = repo("1.14.0-rc3", "1.14.0-rc2");
  expect(main(["--base", behind, "--dry-run"], tmp)).toBe(0);
  expect(git("worktree", "list").split("\n").length).toBe(1);
  expect(git("branch", "--list", "crutcher/*")).toBe("");
});

test("a batch that changes the reference Julia is seen (merge_queue land's trigger)", () => {
  const a = repo("1.14.0-rc1", "1.14.0-rc1");
  const b = repo("1.14.0-rc2", "1.14.0-rc1");
  writeFileSync(join(tmp, "other.txt"), "x\n");
  git("add", ".");
  git("commit", "-qm", "other");
  const c = git("rev-parse", "HEAD");
  expect(changesReference(spawnRunner, tmp, a, b)).toBe(true);
  expect(changesReference(spawnRunner, tmp, b, c)).toBe(false);
  expect(changesReference(spawnRunner, tmp, a, c)).toBe(true);
});
