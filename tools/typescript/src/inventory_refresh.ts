#!/usr/bin/env bun
/**
 * The inventory's export measured again on main, as a PR, when it isn't on the reference Julia (#3292,
 * layer 2). The tests' coverage map is presubmit's and follows a change of reference at once; the
 * inventory's (`docs/design/inventory-coverage.json`) is measured by `inventory.ts`, and lagged the rc2
 * flag day (#3133). `merge_queue.ts land` starts this in the background when a batch it lands changes
 * `tools/reference_julia`; it can be run by hand too.
 *
 *     bun tools/typescript/src/inventory_refresh.ts [--base REF] [--branch NAME] [--force] [--dry-run]
 *
 * It reads the reference (`tools/reference_julia`) and the export's `julia` at REF (default
 * `origin/main`, fetched first), and stops if they agree (unless `--force`). Otherwise, in a worktree of
 * its own at REF (`build/inventory-refresh/wt`): it fetches the Julia checkout (`~/git/julia`) if it
 * lacks the reference's commit, builds the two drivers, runs `inventory.ts all base`, `all stdlib` and
 * `coverage base stdlib`, and writes each root's `analyze` tables beside the log. It commits the export
 * on NAME (default `crutcher/a469d9/inventory-JULIA`), pushes it and opens a PR whose body gives the
 * headline numbers. The pages (base-inventory.md, stdlib-inventory.md) need their prose redone by hand
 * from those tables, so the PR says so; until it lands the console shows the old export as stale (layer 1).
 * The worktree is dropped at the end, with its Bazel output base (`drop_worktree.sh`).
 *
 * `--dry-run` says what it would do, and changes nothing. Tests: `inventory_refresh.test.ts`.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { writeErr, writeOut } from "../lib/output.ts";
import { ROOT } from "../lib/toolkit.ts";

export const EXPORT = "docs/design/inventory-coverage.json";
export const REFERENCE = "tools/reference_julia";
const JULIA_SRC = join(homedir(), "git/julia");

/** The export's Julia, from its first line (`dumpCoverage` puts the head there), or null. */
export function exportJulia(text: string): string | null {
  const m = /"julia": "([^"]*)"/.exec(text.split("\n")[0] ?? "");
  return m ? (m[1] ?? null) : null;
}

/** The headline numbers of an `analyze` page: its statements line. */
export function headline(analyze: string): string {
  return analyze.split("\n").find((l) => l.startsWith("- statements ")) ?? "(no statements line)";
}

export interface Args {
  base: string;
  branch: string | null;
  force: boolean;
  dryRun: boolean;
}

export function parseArgs(argv: string[]): Args {
  const a: Args = { base: "origin/main", branch: null, force: false, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    if (x === "--force") a.force = true;
    else if (x === "--dry-run") a.dryRun = true;
    else if (x === "--base" || x === "--branch") {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${x} needs a value`);
      if (x === "--base") a.base = v;
      else a.branch = v;
    } else throw new Error(`unknown argument: ${x}`);
  }
  return a;
}

function sh(cmd: string[], cwd: string, opts: { quiet?: boolean } = {}): string {
  const [prog = "", ...args] = cmd;
  const done = spawnSync(prog, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", opts.quiet ? "pipe" : "inherit"], maxBuffer: 1 << 28 });
  if (done.status !== 0) throw new Error(`${cmd.join(" ")}: exit ${done.status}${opts.quiet ? `: ${done.stderr}` : ""}`);
  return done.stdout;
}

/** Runs CMD with its output to LOG (appended). */
function logged(cmd: string[], cwd: string, log: string): void {
  writeFileSync(log, `\n$ ${cmd.join(" ")}\n`, { flag: "a" });
  const done = spawnSync("bash", ["-c", `"$@" >> "$0" 2>&1`, log, ...cmd], { cwd, stdio: "ignore" });
  if (done.status !== 0) throw new Error(`${cmd.join(" ")}: exit ${done.status} (see ${log})`);
}

export function main(argv: string[], root = ROOT): number {
  let args: Args;
  try {
    args = parseArgs(argv);
  } catch (e) {
    writeErr(`inventory_refresh.ts: ${(e as Error).message}\nusage: bun tools/typescript/src/inventory_refresh.ts [--base REF] [--branch NAME] [--force] [--dry-run]\n`);
    return 2;
  }
  if (args.base.startsWith("origin/")) sh(["git", "fetch", "-q", "origin"], root);
  const want = sh(["git", "show", `${args.base}:${REFERENCE}`], root, { quiet: true }).trim();
  const have = exportJulia(sh(["git", "show", `${args.base}:${EXPORT}`], root, { quiet: true }));
  const branch = args.branch ?? `crutcher/a469d9/inventory-${want}`;
  if (have === want && !args.force) {
    writeOut(`inventory export: current (Julia ${want} at ${args.base})\n`);
    return 0;
  }
  writeOut(`inventory export: Julia ${have ?? "unknown"}, the reference ${want}: measuring again at ${args.base} onto ${branch}\n`);
  if (args.dryRun) return 0;

  const dir = join(root, "build/inventory-refresh");
  const wt = join(dir, "wt");
  const log = join(dir, "refresh.log");
  mkdirSync(dir, { recursive: true });
  writeFileSync(log, `inventory_refresh: ${new Date().toISOString()}, ${args.base}, Julia ${want}\n`);
  if (existsSync(wt)) sh([join(root, "tools/shell/drop_worktree.sh"), wt, "--force"], root);
  sh(["git", "worktree", "add", "-q", "-B", branch, wt, args.base], root);
  try {
    const commit = sh([join(wt, "tools/shell/julia_probe.sh"), "-e", "print(Base.GIT_VERSION_INFO.commit)"], wt, { quiet: true }).trim();
    if (spawnSync("git", ["-C", JULIA_SRC, "cat-file", "-e", `${commit}^{commit}`]).status !== 0) logged(["git", "-C", JULIA_SRC, "fetch", "-q", "origin"], wt, log);
    logged(["tools/bazel", "build", "//crates/verne/lower/driver:lower_driver_unproved", "//crates/verne/syntax/driver:syntax_driver_unproved"], wt, log);
    const verne = sh(["git", "rev-parse", "--short=9", "HEAD"], wt, { quiet: true }).trim();
    const inv = ["bun", "tools/typescript/src/inventory.ts"];
    for (const r of ["base", "stdlib"]) logged([...inv, "all", r, "--verne", verne], wt, log);
    logged([...inv, "coverage", "base", "stdlib"], wt, log);
    const tables: string[] = [];
    for (const r of ["base", "stdlib"]) {
      const md = sh([...inv, "analyze", r], wt, { quiet: true });
      writeFileSync(join(dir, `analyze-${r}.md`), md);
      tables.push(`- ${r}: ${headline(md).slice(2)}`);
    }
    sh(["git", "add", EXPORT], wt);
    const subject = `docs: the inventory's export measured again under Julia ${want}, at ${verne} (#3292)`;
    const body = [
      `The reference Julia is ${want}, and the inventory's export was ${have ?? "unknown"}'s. Measured again by`,
      "`tools/typescript/src/inventory_refresh.ts` (`inventory.ts all base`, `all stdlib`, `coverage base stdlib`),",
      `with the drivers built at ${verne}:`,
      "",
      ...tables,
      "",
      "The inventory pages (docs/design/base-inventory.md, stdlib-inventory.md) still give the earlier",
      `measurement: their tables are in ${dir}/analyze-*.md, and their prose needs redoing by hand.`,
    ].join("\n");
    sh(["git", "commit", "-q", "-m", `${subject}\n\n${body}\n`], wt);
    sh(["bun", "tools/typescript/src/push.ts", "--force-with-lease", "-u", "origin", branch], wt);
    const pr = sh(["gh", "pr", "create", "--base", "main", "--head", branch, "--title", subject, "--body", `${body}\n\nPart of #3292.`], wt, { quiet: true }).trim();
    writeOut(`inventory export: ${pr}\n`);
  } finally {
    spawnSync(join(root, "tools/shell/drop_worktree.sh"), [wt, "--force"], { cwd: root, stdio: "inherit" });
  }
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
