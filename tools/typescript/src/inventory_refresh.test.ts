// Tests of tools/typescript/src/inventory_refresh.ts (#3292, layer 2): reading the export's Julia, the
// command line, and the decision (current, or measure again) on a scratch repository, in a dry run.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { changesReference, spawnRunner } from "../lib/merge_queue.ts";
import { exportJulia, headline, main, parseArgs } from "./inventory_refresh.ts";

let tmp = "";
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "inventory-refresh-test-"));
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

test("the export's Julia, from its head line", () => {
  expect(exportJulia('{"measured": "2026-12-28", "verne": "e469089d0", "julia": "1.14.0-rc2", "julia_commit": "ca0c"},\n"gaps": []')).toBe("1.14.0-rc2");
  expect(exportJulia("{}")).toBeNull();
  expect(headline("# base\n- files 200\n- statements 14,341, lower 10,647 (74%), stopped 3,694\n")).toBe("- statements 14,341, lower 10,647 (74%), stopped 3,694");
});

test("the command line", () => {
  expect(parseArgs([])).toEqual({ base: "origin/main", branch: null, force: false, dryRun: false });
  expect(parseArgs(["--base", "HEAD", "--branch", "b", "--force", "--dry-run"])).toEqual({ base: "HEAD", branch: "b", force: true, dryRun: true });
  expect(() => parseArgs(["--base"])).toThrow("--base needs a value");
  expect(() => parseArgs(["--nope"])).toThrow("unknown argument: --nope");
  expect(main(["--nope"], tmp)).toBe(2);
});

test("an export on the reference is current; one behind it is measured again (a dry run changes nothing)", () => {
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
