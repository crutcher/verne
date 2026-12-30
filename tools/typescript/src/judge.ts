#!/usr/bin/env bun
/**
 * Runs a check and prints only what breaks its policy, each with the next step; nothing when it holds
 * (#3448, the maintainer's direction of 2026-12-28: calls that need interpretation are wrapped by policy
 * tools that surface violations). On 2026-12-27/28 agents read and interpreted by hand about 57 tool
 * outputs per handed-off layer: builds, `sleep`-and-`tail` polls of background jobs, `git status`, the
 * check tools. Each call is a turn that re-reads the whole context (about 190k tokens a turn), and its
 * output stays in context for the rest of the run. A judged check is one call whose output is empty when
 * all is well.
 *
 *     bun tools/typescript/src/judge.ts NAME [ARGS...]            run ruleset NAME's command, judge its output
 *     bun tools/typescript/src/judge.ts NAME --log FILE [--wait]  judge an existing log instead (a background
 *                                                                 job's); --wait first waits for its end: the
 *                                                                 ruleset's `done` line, quiet.sh's last line
 *                                                                 (`quiet: exit N`) or `# exit N` (END)
 *     bun tools/typescript/src/judge.ts NAME -- CMD...            judge another command line by NAME's rules
 *     bun tools/typescript/src/judge.ts wait ID... [--timeout S]  block until judged runs finish, then print
 *                                                                 their verdicts: one call instead of polling
 *     bun tools/typescript/src/judge.ts --list                    the rulesets, a line each
 *     options: --as ID (the run's id, for `wait`; NAME by default), --timeout S (540 by default)
 *
 * The rulesets are repo data, `judge_rules.json` beside this file: for each check, its command and its
 * rules (`forbid`, `require`, `count`), each with what is wrong and the next step. Its header says how a
 * rule reads. The rulesets: `worktree` (on your own branch, nothing uncommitted or half done), `pr`
 * (merge state, `in-batch`, checks), `bazel`, `static` (presubmit --static and the ledger), `difftest`,
 * `julia_tests`, `binary_check`, `refusals`, `ledger`, `layer_check` (its table's failed steps only).
 *
 * A background job's log ends where `--wait` can see it (#3448: 7.4 reads of job output and 14 polls
 * per layer on 2026-12-27/28): a judged run's log ends with `# exit N`; any other job does when run
 * through quiet.sh, or as `CMD; echo "# exit $?"`; and the rulesets whose tool prints a last line of its
 * own name it as `done`.
 *
 * Output, only on a violation: a line per broken rule, `✗ NAME/RULE: what (count) → next: step`, its
 * evidence lines indented below it, then the log's path. The command's whole output goes to
 * `build/judge/ID.log`, and the run's state to `build/judge/ID.json`, which `wait` reads. Run a long check
 * with run_in_background, keep working, and `judge.ts wait ID` when you need its verdict; never poll with
 * `sleep`. Exits 0 when every rule holds, 1 on a violation, 2 on a usage error, 3 when `wait` times out.
 * Tests: `judge.test.ts`.
 */
import { spawn } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { ROOT } from "../lib/toolkit.ts";
import { filter, strip } from "./quiet.ts";

export type Rule = {
  id: string; say: string; next: string;
  forbid?: string; require?: string; count?: string; max?: number; evidence?: string; show?: number;
};
export type Ruleset = { about: string; command: string; done?: string; rules: Rule[] };
export type Violation = { rule: string; say: string; next: string; n: number; evidence: string[] };
type RunState = { pid: number; log: string; started: string; done?: { code: number; out: string } };

const USAGE =
  "usage: judge.ts NAME [ARGS...] | NAME --log FILE [--wait] | NAME -- CMD... | wait ID... | --list  [--as ID] [--timeout S]";
const DIR = join(ROOT, "build", "judge");
const CUT = 200;
/** The end of any job's log, whatever its ruleset: quiet.sh's last line, or the `# exit N` judge writes. */
export const END = /^(quiet: exit \d+ |# exit \d+$)/;

export function loadRules(path = join(import.meta.dir, "judge_rules.json")): Record<string, Ruleset> {
  const all = JSON.parse(readFileSync(path, "utf8")) as Record<string, Ruleset | string>;
  return Object.fromEntries(Object.entries(all).filter(([k]) => !k.startsWith("//"))) as Record<string, Ruleset>;
}

/** A word quoted for bash, when it needs it. */
export function quote(s: string): string {
  return /^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`;
}

/** The command line for `args`: in place of `{args}`, or after the command. */
export function commandFor(rs: Ruleset, args: string[]): string {
  const a = args.map(quote).join(" ");
  if (rs.command.includes("{args}")) return rs.command.replaceAll("{args}", a);
  return a ? `${rs.command} ${a}` : rs.command;
}

const cut = (l: string) => ([...l].length > CUT ? `${[...l].slice(0, CUT - 1).join("")}…` : l);

/** The violations of `rs` in `text`; `status` is the command's exit (null for a log judged after the fact). */
export function judge(name: string, rs: Ruleset, text: string, status: number | null): Violation[] {
  const lines = strip(text).split("\n");
  const out: Violation[] = [];
  for (const r of rs.rules) {
    const show = r.show ?? 3;
    const ev = (matched: string[]) => {
      const pick = r.evidence ? lines.filter((l) => new RegExp(r.evidence!).test(l)) : matched;
      return [...new Set(pick)].slice(0, show).map(cut);
    };
    const v = (n: number, matched: string[]) => out.push({ rule: `${name}/${r.id}`, say: r.say, next: r.next, n, evidence: ev(matched) });
    if (r.forbid) {
      const re = new RegExp(r.forbid);
      const hit = lines.filter((l) => re.test(l));
      if (hit.length) v(hit.length, hit);
    } else if (r.require) {
      const re = new RegExp(r.require);
      if (!lines.some((l) => re.test(l))) v(0, []);
    } else if (r.count) {
      const re = new RegExp(r.count);
      const over = lines.filter((l) => {
        const m = re.exec(l);
        return m !== null && Number(m[1]) > (r.max ?? 0);
      });
      if (over.length) v(over.reduce((s, l) => s + Number(re.exec(l)![1]), 0), over);
    }
  }
  if (status !== null && status !== 0 && out.length === 0) {
    const s = filter(lines, 5);
    out.push({
      rule: `${name}/exit`, say: `the command exited ${status}`, next: "read its failing lines below; the whole output is in the log", n: 0,
      evidence: (s.kept.length ? s.kept : lines.filter((l) => l.trim()).slice(-5)).map(cut),
    });
  }
  return out;
}

/** What is printed: nothing when there are no violations. */
export function render(vs: Violation[], log: string): string {
  if (!vs.length) return "";
  const body = vs.map((v) => [`✗ ${v.rule}: ${v.say}${v.n > 1 ? ` (${v.n})` : ""} → next: ${v.next}`, ...v.evidence.map((l) => `    ${l}`)].join("\n"));
  return `${body.join("\n")}\nlog: ${log}\n`;
}

function statePath(id: string): string {
  return join(DIR, `${id.replace(/[^\w.-]/g, "_")}.json`);
}

/** Runs `cmd` under bash in the current directory, its output to `log`; resolves to its exit status. */
function runTo(cmd: string, log: string): Promise<{ code: number; text: string }> {
  return new Promise((done) => {
    const file = createWriteStream(log);
    const chunks: Buffer[] = [];
    const p = spawn("bash", ["-c", cmd], { stdio: ["ignore", "pipe", "pipe"] });
    const take = (b: Buffer) => { chunks.push(b); file.write(b); };
    p.stdout.on("data", take);
    p.stderr.on("data", take);
    p.on("close", (code, signal) => {
      const status = code ?? (signal ? 128 : 1);
      file.end(`# exit ${status}\n`, () => done({ code: status, text: Buffer.concat(chunks).toString("utf8") }));
    });
  });
}

/** Waits for `id`'s run to finish, up to `timeout` seconds; its verdict, or why there is none. */
export async function waitFor(id: string, timeout: number, sleep = (ms: number) => Bun.sleep(ms), alive = pidAlive): Promise<{ code: number; out: string }> {
  const path = statePath(id);
  const end = Date.now() + timeout * 1000;
  for (;;) {
    if (!existsSync(path)) return { code: 2, out: `judge: no run ${id} (${relative(process.cwd(), path)}); start one first\n` };
    const st = JSON.parse(readFileSync(path, "utf8")) as RunState;
    if (st.done) return st.done;
    if (!alive(st.pid)) return { code: 1, out: `✗ ${id}: the run stopped without a verdict (killed?) → next: run it again\nlog: ${st.log}\n` };
    if (Date.now() >= end) return { code: 3, out: `judge: ${id} still running after ${timeout} s → next: judge.ts wait ${id} again\nlog: ${st.log}\n` };
    await sleep(2000);
  }
}

function pidAlive(pid: number): boolean {
  try { process.kill(pid, 0); return true; } catch { return false; }
}

/** Waits until `file` holds a line matching `done`, up to `timeout` seconds; false on timeout. */
async function waitForLine(file: string, done: RegExp, timeout: number): Promise<boolean> {
  const end = Date.now() + timeout * 1000;
  for (;;) {
    if (existsSync(file) && strip(readFileSync(file, "utf8")).split("\n").some((l) => done.test(l))) return true;
    if (Date.now() >= end) return false;
    await Bun.sleep(2000);
  }
}

export async function main(argv: string[], out: (s: string) => void = (s) => process.stdout.write(s), rules = loadRules()): Promise<number> {
  const opt = (flag: string): string | undefined => {
    const i = argv.indexOf(flag);
    if (i < 0) return undefined;
    const v = argv[i + 1];
    argv = [...argv.slice(0, i), ...argv.slice(i + 2)];
    return v;
  };
  const dashdash = argv.indexOf("--");
  const custom = dashdash >= 0 ? argv.slice(dashdash + 1) : null;
  if (custom) argv = argv.slice(0, dashdash);
  const timeout = Number(opt("--timeout") ?? 540);
  const as = opt("--as");
  const log = opt("--log");
  const waitLine = argv.includes("--wait");
  argv = argv.filter((a) => a !== "--wait");
  if (argv[0] === "--list") {
    for (const [k, rs] of Object.entries(rules)) out(`${k.padEnd(13)} ${rs.about}\n`);
    return 0;
  }
  if (argv[0] === "wait") {
    if (argv.length < 2 || !Number.isFinite(timeout)) { out(`${USAGE}\n`); return 2; }
    let code = 0;
    const end = Date.now() + timeout * 1000;
    for (const id of argv.slice(1)) {
      const r = await waitFor(id, Math.max(0, (end - Date.now()) / 1000));
      out(r.out);
      code = Math.max(code, r.code);
    }
    return code;
  }
  const name = argv[0];
  if (!name || name.startsWith("-") || !Number.isFinite(timeout)) { out(`${USAGE}\n`); return 2; }
  const rs = rules[name];
  if (!rs) { out(`judge: no ruleset ${name}; judge.ts --list\n`); return 2; }
  if (log) {
    if (waitLine) {
      const end = rs.done ? new RegExp(`${rs.done}|${END.source}`) : END;
      if (!(await waitForLine(log, end, timeout))) { out(`judge: ${log} has no ${name} verdict after ${timeout} s → next: judge.ts ${name} --log ${log} --wait again\n`); return 3; }
    }
    if (!existsSync(log)) { out(`judge: no ${log}\n`); return 2; }
    const s = render(judge(name, rs, readFileSync(log, "utf8"), null), log);
    out(s);
    return s ? 1 : 0;
  }
  const cmd = custom ? custom.map(quote).join(" ") : commandFor(rs, argv.slice(1));
  const id = as ?? name;
  mkdirSync(DIR, { recursive: true });
  const logPath = join(DIR, `${id.replace(/[^\w.-]/g, "_")}.log`);
  const shown = relative(process.cwd(), logPath).startsWith("..") ? logPath : relative(process.cwd(), logPath);
  const state: RunState = { pid: process.pid, log: shown, started: new Date().toISOString() };
  writeFileSync(statePath(id), JSON.stringify(state));
  const { code, text } = await runTo(cmd, logPath);
  const s = render(judge(name, rs, text, code), shown);
  const verdict = s ? 1 : 0;
  writeFileSync(statePath(id), JSON.stringify({ ...state, done: { code: verdict, out: s } }));
  out(s);
  return verdict;
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
