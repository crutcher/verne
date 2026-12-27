#!/usr/bin/env bun
/**
 * Runs a long command and prints only what needs acting on (#2818): failures, open goals, `did NOT
 * complete`, and one summary line with the full log's path. Every line an agent reads is read again on
 * each later call, so a build's or a test run's thousand lines of progress cost far more than the run.
 *
 *     tools/shell/quiet.sh bazel build //crates/math/nat
 *     tools/shell/quiet.sh bazel run //crates/math/nat:nat.dev -- --only add_
 *     tools/shell/quiet.sh bazel test //crates/verne/eval/...
 *     tools/shell/quiet.sh bun tools/typescript/src/difftest.ts eval --fuzz 2000 --seed 1 --no-build
 *     tools/shell/quiet.sh tools/shell/presubmit.sh --static
 *     tools/shell/quiet.sh --keep 80 CMD ...      keep up to 80 lines (40 by default)
 *     tools/shell/quiet.sh 'CMD | OTHER'          one argument with a space runs under bash -c
 *
 * The output, standard error included and colours removed, goes whole to `build/quiet/` (the 50 newest
 * logs are kept). What is printed:
 * - each line that reports a failure: `error`, `ERROR:`, `FAIL`, `FAILED`, `TIMEOUT`, `panicked`,
 *   `did NOT complete`, a Rattle error's `-->` location, an open goal (`    goal`), a test runner's failed
 *   test (`(fail)`, `✗`), and difftest's disagreements (`driver:`, `julia:`, `regression`, `too slow`);
 * - bazel's test totals (`Executed N out of M tests`), and presubmit's verdict (`The static checks passed.`);
 * - then one line: the exit status, the time, how many lines were kept of how many, the open goals, the
 *   command's own last line (most tools end with their summary), and the log's path.
 *
 * Repeated lines are printed once. It exits with the command's status.
 */
import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join, relative } from "node:path";
import { ROOT } from "../lib/toolkit.ts";

const USAGE = "usage: tools/shell/quiet.sh [--keep N] [--] CMD [ARGS...]";
export const LOGS = join(ROOT, "build", "quiet");
const KEEP_LOGS = 50;

// biome-ignore lint: the escape is the point.
const ANSI = /\x1b\[[0-9;?]*[A-Za-z]|\x1b\][^\x07]*\x07|\r/g;
export const strip = (s: string) => s.replace(ANSI, "");

/** The lines worth printing: each a failure, a goal, a location, or a total. */
export const KEEP: RegExp[] = [
  /^\s*error\b/i,
  /\bERROR:/,
  /\bFAIL(ED|URE)?\b/,
  /\bTIMEOUT\b|\bNO STATUS\b/,
  /did NOT complete/,
  /panicked\b|^Traceback /,
  /^\s*-->\s/,
  /^ {4}goal\b/,
  /^\s*\(fail\)|^\s*✗/,
  /^\s+(driver|julia):\s|^\s*regression\s|^\s*too slow:/,
  /^Executed \d+ out of \d+ tests?/,
  /^(The (static|smoke) checks? passed|Presubmit passed|The steps that ran passed)/,
];
const GOAL = /^ {4}goal\b/;

export type Summary = { kept: string[]; total: number; goals: number; last: string; dropped: number };

/** What to print of `lines` (colours already removed): at most `keep` lines, repeats once. */
export function filter(lines: string[], keep: number): Summary {
  const kept: string[] = [];
  const seen = new Set<string>();
  let goals = 0;
  let dropped = 0;
  let last = "";
  let total = 0;
  for (const line of lines) {
    if (line.trim()) {
      last = line.trim();
      total += 1;
    }
    if (!KEEP.some((re) => re.test(line))) continue;
    if (GOAL.test(line)) goals += 1;
    if (seen.has(line)) continue;
    seen.add(line);
    if (kept.length < keep) kept.push(line);
    else dropped += 1;
  }
  return { kept, total, goals, last, dropped };
}

/** The summary line. */
export function summaryLine(s: Summary, status: number, seconds: number, log: string): string {
  const parts = [`quiet: exit ${status} in ${seconds.toFixed(0)} s`, `kept ${s.kept.length + s.dropped} of ${s.total} lines`];
  if (s.dropped) parts.push(`${s.dropped} not shown`);
  if (s.goals) parts.push(`${s.goals} open goals`);
  const last = [...s.last].length > 120 ? `${[...s.last].slice(0, 119).join("")}…` : s.last;
  if (last && !s.kept.includes(s.last)) parts.push(`last: ${last}`);
  parts.push(`log ${log}`);
  return parts.join("; ");
}

/** A log's name: the time and the command's first words, made safe for a file name. */
export function logName(argv: string[], now: Date = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\..*/, "");
  const words = argv.join(" ").split(/\s+/).filter((w) => !w.startsWith("-")).slice(0, 3).map((w) => w.split("/").filter(Boolean).at(-1) ?? "");
  return `${stamp}-${words.join("-").replace(/[^\w.-]+/g, "_").slice(0, 60)}.log`;
}

function prune(dir: string): void {
  const logs = readdirSync(dir).filter((f) => f.endsWith(".log")).sort();
  for (const f of logs.slice(0, Math.max(0, logs.length - KEEP_LOGS))) rmSync(join(dir, f), { force: true });
}

export async function main(argv: string[], logs: string = LOGS): Promise<number> {
  let keep = 40;
  let i = 0;
  for (; i < argv.length; i++) {
    const a = argv[i] ?? "";
    if (a === "--keep") keep = Number(argv[++i]);
    else if (a === "--") {
      i++;
      break;
    } else break;
  }
  const cmd = argv.slice(i);
  if (!cmd.length || !(keep >= 0)) {
    console.error(USAGE);
    return 2;
  }
  mkdirSync(logs, { recursive: true });
  const log = join(logs, logName(cmd));
  const out = createWriteStream(log);
  const t0 = performance.now();
  const [file, args] = cmd.length === 1 && /\s/.test(cmd[0] ?? "") ? ["bash", ["-c", cmd[0] ?? ""]] : [cmd[0] ?? "", cmd.slice(1)];
  const child = spawn(file, args, { stdio: ["inherit", "pipe", "pipe"] });
  const lines: string[] = [];
  let partial = "";
  const take = (chunk: Buffer) => {
    const text = strip(partial + chunk.toString("utf8"));
    out.write(chunk);
    const parts = text.split("\n");
    partial = parts.pop() ?? "";
    lines.push(...parts);
  };
  child.stdout.on("data", take);
  child.stderr.on("data", take);
  const status: number = await new Promise((done) => {
    child.on("error", (e) => {
      lines.push(`error: ${e.message}`);
      done(127);
    });
    child.on("close", (code, signal) => done(code ?? (signal ? 128 : 1)));
  });
  if (partial) lines.push(partial);
  await new Promise((done) => out.end(done));
  prune(logs);
  const s = filter(lines, keep);
  for (const l of s.kept) console.log(l);
  const where = relative(process.cwd(), log).startsWith("..") ? log : relative(process.cwd(), log);
  console.log(summaryLine(s, status, (performance.now() - t0) / 1000, where));
  return status;
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
