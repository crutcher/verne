#!/usr/bin/env bun
/**
 * The corpus map's nightly refresh (#4010's D4 and D6, layer #4028): every unit measured at every rung
 * the tools measure today, on `origin/main`, with nothing reused, and opened as a PR.
 *
 *     bun tools/typescript/src/corpus_nightly.ts [--base REF] [--branch NAME] [--dry-run]
 *
 * In a worktree of its own at REF (default `origin/main`, fetched first; `build/corpus-nightly/wt`), it
 * fetches the Julia checkout (`~/git/julia`) if it lacks the reference's commit, builds the two drivers,
 * runs `inventory.ts all ROOT` for each root (`base`, `stdlib`, `packages`: the parse and lower rungs),
 * then `coverage` over all three (`docs/design/inventory-coverage.json`, with each root's `grounded`),
 * and writes each root's `analyze` tables beside the log (`build/corpus-nightly/`). It commits the
 * export on NAME (default `crutcher/a469d9/corpus-nightly`), pushes it (`push.ts --force-with-lease`)
 * and opens a PR, or updates the open one on NAME, whose body gives each root's headline and time.
 * The worktree is dropped at the end, with its Bazel output base (`drop_worktree.sh`).
 *
 * The load and tests rungs (`julia_tests.ts check --all`, `stdlib_reach.ts`) stay in the full presubmit,
 * whose export the merge queue commits per batch, until #4023 moves them here. Scheduling is the
 * maintainer's: a cron line is in docs/design/conformance-corpus.md, and this tool installs none.
 * `merge_queue.ts land` also starts it in the background after a batch that changes
 * `tools/reference_julia`. It replaces `inventory_refresh.ts` (#3292), which measured only then.
 *
 * `--dry-run` says what it would do, and changes nothing. Tests: `corpus_nightly.test.ts`.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { writeErr, writeOut } from "../lib/output.ts";
import { ROOT } from "../lib/toolkit.ts";

export const EXPORT = "docs/design/inventory-coverage.json";
export const REFERENCE = "tools/reference_julia";
export const BRANCH = "crutcher/a469d9/corpus-nightly";
/** The roots measured, in order: Base first, since the others lower against nothing of it yet. */
export const ROOTS = ["base", "stdlib", "packages"] as const;
const JULIA_SRC = join(homedir(), "git/julia");
const REPO = "crutcher/verne";

/** The headline numbers of an `analyze` page: its statements line. */
export function headline(analyze: string): string {
  return analyze.split("\n").find((l) => l.startsWith("- statements ")) ?? "(no statements line)";
}

export interface Args {
  base: string;
  branch: string;
  dryRun: boolean;
}

export function parseArgs(argv: string[]): Args {
  const a: Args = { base: "origin/main", branch: BRANCH, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    if (x === "--dry-run") a.dryRun = true;
    else if (x === "--base" || x === "--branch") {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${x} needs a value`);
      if (x === "--base") a.base = v;
      else a.branch = v;
    } else throw new Error(`unknown argument: ${x}`);
  }
  return a;
}

/** One root's line of the PR body: its headline (without the bullet) and its time. */
export interface Measured {
  root: string;
  headline: string;
  seconds: number;
}

/** The commit's subject and body (the PR's too). */
export function message(verne: string, julia: string, rows: Measured[]): { subject: string; body: string } {
  const subject = `docs: the corpus map measured again at ${verne}, under Julia ${julia} (#4028)`;
  const body = [
    "The nightly refresh (`tools/typescript/src/corpus_nightly.ts`, #4010's D4: every unit, every rung it",
    `measures, nothing reused): \`inventory.ts all\` per root, then \`coverage ${ROOTS.join(" ")}\`, with the drivers built at ${verne}.`,
    "",
    ...rows.map((r) => `- ${r.root}: ${r.headline.replace(/^- /, "")} (${r.seconds} s)`),
    "",
    "The load and tests rungs are presubmit's export (`julia-tests-coverage.json`) until #4023. The inventory",
    "pages' prose (base-inventory.md, stdlib-inventory.md) is not redone by this; their tables are in",
    "build/corpus-nightly/analyze-*.md of the run.",
  ].join("\n");
  return { subject, body };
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
    writeErr(`corpus_nightly.ts: ${(e as Error).message}\nusage: bun tools/typescript/src/corpus_nightly.ts [--base REF] [--branch NAME] [--dry-run]\n`);
    return 2;
  }
  if (args.base.startsWith("origin/")) sh(["git", "fetch", "-q", "origin"], root);
  const julia = sh(["git", "show", `${args.base}:${REFERENCE}`], root, { quiet: true }).trim();
  writeOut(`corpus nightly: measuring ${ROOTS.join(", ")} at ${args.base} under Julia ${julia}, onto ${args.branch}\n`);
  if (args.dryRun) return 0;

  const dir = join(root, "build/corpus-nightly");
  const wt = join(dir, "wt");
  const log = join(dir, "nightly.log");
  mkdirSync(dir, { recursive: true });
  writeFileSync(log, `corpus_nightly: ${new Date().toISOString()}, ${args.base}, Julia ${julia}\n`);
  if (existsSync(wt)) sh([join(root, "tools/shell/drop_worktree.sh"), wt, "--force"], root);
  sh(["git", "worktree", "add", "-q", "-B", args.branch, wt, args.base], root);
  try {
    const commit = sh([join(wt, "tools/shell/julia_probe.sh"), "-e", "print(Base.GIT_VERSION_INFO.commit)"], wt, { quiet: true }).trim();
    if (spawnSync("git", ["-C", JULIA_SRC, "cat-file", "-e", `${commit}^{commit}`]).status !== 0) logged(["git", "-C", JULIA_SRC, "fetch", "-q", "origin"], wt, log);
    logged(["tools/bazel", "build", "//crates/verne/lower/driver:lower_driver_unproved", "//crates/verne/syntax/driver:syntax_driver_unproved"], wt, log);
    const verne = sh(["git", "rev-parse", "--short=9", "HEAD"], wt, { quiet: true }).trim();
    const inv = ["bun", "tools/typescript/src/inventory.ts"];
    const rows: Measured[] = [];
    for (const r of ROOTS) {
      const t0 = Date.now();
      logged([...inv, "all", r, "--verne", verne], wt, log);
      const seconds = Math.round((Date.now() - t0) / 1000);
      const md = sh([...inv, "analyze", r], wt, { quiet: true });
      writeFileSync(join(dir, `analyze-${r}.md`), md);
      rows.push({ root: r, headline: headline(md), seconds });
    }
    logged([...inv, "coverage", ...ROOTS], wt, log);
    sh(["git", "add", EXPORT], wt);
    const { subject, body } = message(verne, julia, rows);
    sh(["git", "commit", "-q", "-m", `${subject}\n\n${body}\n`], wt);
    sh(["bun", "tools/typescript/src/push.ts", "--force-with-lease", "-u", "origin", args.branch], wt);
    const open = sh(["gh", "pr", "list", "-R", REPO, "--head", args.branch, "--state", "open", "--json", "number", "-q", ".[0].number"], wt, { quiet: true }).trim();
    if (open !== "") {
      sh(["gh", "pr", "edit", open, "-R", REPO, "--title", subject, "--body", `${body}\n\nPart of #4010.`], wt, { quiet: true });
      writeOut(`corpus nightly: updated #${open}\n`);
    } else {
      const pr = sh(["gh", "pr", "create", "-R", REPO, "--base", "main", "--head", args.branch, "--title", subject, "--body", `${body}\n\nPart of #4010.`], wt, { quiet: true }).trim();
      writeOut(`corpus nightly: ${pr}\n`);
    }
  } finally {
    spawnSync(join(root, "tools/shell/drop_worktree.sh"), [wt, "--force"], { cwd: root, stdio: "inherit" });
  }
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
