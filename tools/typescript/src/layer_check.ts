/**
 * One command for a layer's standard checks (#3448, lever 1): every check an agent runs before handing
 * off a layer, for the crates it touched, with one compact table as its whole output. Each separate
 * check was a tool call whose output stayed in the agent's context for the rest of its run; this is one
 * call and about fifteen lines.
 *
 *     tools/shell/layer_check.sh --crates eval,lower            the checks for those crates
 *     tools/shell/layer_check.sh --crates eval --skip julia_tests,binary_check
 *     tools/shell/layer_check.sh --crates eval --only bazel,static
 *     tools/shell/layer_check.sh --crates eval --plan           the commands, run nothing
 *     tools/shell/layer_check.sh --crates eval --fuzz 2000      difftest's generated cases (500 by default)
 *
 * The steps, by name (for `--skip` and `--only`):
 * - `bazel`: one `bazel test` (bazelisk, which runs `tools/bazel`, the gate) of each crate's `//DIR/...`, `//tests/conformance/...`,
 *   `//tests/drivers/...` and `//crates/verne/cli` (a test builds every target named, so the drivers are
 *   built by the same call). When `binary_check` or `julia_tests` is chosen, the binary they run,
 *   `//crates/verne/cli/verne` (not inside `//crates/verne/cli`, the library), is named too, with
 *   `--keep_going`: before, they ran whatever binary was last built (stale R2500 failures, 2026-12-29).
 *   With `--only` leaving `bazel` out, a `bazel build --keep_going` of the binary alone stands in for it;
 *   `--skip bazel` builds nothing. The call names tests in place of libraries, since building a library
 *   proves its tests a second time, and loses no proof by it (#3266, `lib/proved_once.ts`; `--plan` shows
 *   it). One call holds one of the Bazel gate's slots (`tools/bazel`, at most two builds on the machine),
 *   never two.
 * - `static`: `presubmit.sh --static`, which also runs `refusals.ts --check`, `builtins_audit.ts --check`
 *   and the proof ledgers, with `proof_ledger.ts --missing --since origin/main`'s warnings counted here.
 *   It runs beside `bazel`: it takes no Bazel slot.
 * - `difftest:CRATE`: for each crate that has a difftest (`difftest.ts --crates`), with `--no-build
 *   --reuse` (a recorded pass for the same inputs runs nothing), under `probe.sh --mem 1G` (the memory
 *   gate) where `systemd-run` is there; two at a time.
 * - `binary_check`: `binary_check.ts`, the built `verne` on the conformance programs.
 * - `julia_tests`: `julia_tests.ts check`, the expected-pass set of Julia's own tests.
 * The steps after `bazel` need its build, so they wait for it, and are skipped (`skip`, with the
 * reason) when it fails. Once it has passed they run at the same time (#3565): the difftests two at a
 * time, beside `binary_check` and `julia_tests`, none of which builds or writes what another reads.
 *
 * The output (the quiet mode, lever 2): a line per step with its status, time and key counts (bazel's
 * tests, difftest's agree and differ, the binary's runs, the ledger's warnings), then, for each step that
 * failed, its first failing lines (`quiet.ts`'s filter, at most `--keep`, 8 by default). Each step's
 * whole output goes to `build/layer_check/<time>/<step>.log`. It exits 1 if a step failed, 2 on a usage
 * error. Tests: `layer_check.test.ts`.
 */
import { spawn, spawnSync } from "node:child_process";
import { createWriteStream, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { hasTest, proveOnce } from "../lib/proved_once.ts";
import { ROOT } from "../lib/toolkit.ts";
import { filter, strip } from "./quiet.ts";

export type Step = { name: string; argv: string[]; after: "bazel" | null; group: "bazel" | "static" | "difftest" | "beside" };
export type Result = { step: Step; status: "pass" | "fail" | "skip" | "warn"; seconds: number; counts: string; first: string[]; log: string };

const USAGE = "usage: tools/shell/layer_check.sh --crates A,B [--skip S,...] [--only S,...] [--fuzz N] [--keep N] [--plan]";

/** The steps for `crates`: `dirs` maps a crate to its directory, `diffable` is difftest's crates. */
export function steps(crates: string[], dirs: Map<string, string>, diffable: string[], fuzz = 500, memoryCap = true): Step[] {
  const targets = [...crates.map((c) => `//${dirs.get(c)}/...`), "//tests/conformance/...", "//tests/drivers/...", "//crates/verne/cli"];
  const cap = memoryCap ? ["tools/shell/probe.sh", "--mem", "1G"] : [];
  return [
    { name: "bazel", argv: ["bazel", "test", ...targets], after: null, group: "bazel" },
    { name: "static", argv: ["tools/shell/presubmit.sh", "--static"], after: null, group: "static" },
    ...crates.filter((c) => diffable.includes(c)).map((c): Step => ({
      name: `difftest:${c}`, argv: [...cap, "bun", "tools/typescript/src/difftest.ts", c, "--no-build", "--reuse", "--fuzz", String(fuzz), "--seed", "1"],
      after: "bazel", group: "difftest" })),
    { name: "binary_check", argv: ["bun", "tools/typescript/src/binary_check.ts"], after: "bazel", group: "beside" },
    { name: "julia_tests", argv: ["bun", "tools/typescript/src/julia_tests.ts", "check"], after: "bazel", group: "beside" },
  ];
}

/** The binary that `binary_check` and `julia_tests` run. */
export const BINARY = "//crates/verne/cli/verne";

/** `picked` with the binary built when a step runs it: named in the `bazel` step, or, when `--only` left
 * that out (and `--skip bazel` didn't), built by a `bazel` step of its own. */
export function withBinary(picked: Step[], skip: string[]): Step[] {
  if (!picked.some((s) => s.name === "binary_check" || s.name === "julia_tests")) return picked;
  if (picked.some((s) => s.name === "bazel")) {
    return picked.map((s) => s.name === "bazel" ? { ...s, argv: [...s.argv.slice(0, 2), "--keep_going", ...s.argv.slice(2), BINARY] } : s);
  }
  if (skip.includes("bazel")) return picked;
  return [{ name: "bazel", argv: ["bazel", "build", "--keep_going", BINARY], after: null, group: "bazel" }, ...picked];
}

/** Whether a step is chosen by `--only` and `--skip` (a name, or a prefix ending `:` or the bare
 * `difftest` for every difftest step). */
export function chosen(step: Step, only: string[], skip: string[]): boolean {
  const named = (n: string) => n === step.name || step.name.startsWith(`${n}:`);
  return (only.length === 0 || only.some(named)) && !skip.some(named);
}

/** A step's key counts, read from its output. */
export function counts(step: Step, text: string): string {
  const lines = strip(text).split("\n");
  const last = (re: RegExp) => [...lines].reverse().find((l) => re.test(l));
  if (step.group === "bazel") {
    const ex = last(/^Executed \d+ out of \d+ tests?/);
    const failed = lines.filter((l) => /\b(FAILED|TIMEOUT|NO STATUS)\b/.test(l) && l.startsWith("//")).length;
    const m = ex && /^Executed (\d+) out of (\d+) tests?:?\s*(.*?)\.?$/.exec(ex);
    if (m) return `${m[3] || `${m[2]} tests`} (${m[1]} of ${m[2]} run, the rest cached)${failed ? `; ${failed} failed` : ""}`;
    const errors = lines.filter((l) => /\bERROR:/.test(l)).length;
    return errors ? `${errors} errors` : "";
  }
  if (step.group === "static") {
    const missing = lines.filter((l) => /^warning: .*has a contract/.test(l)).length;
    const error = last(/^error: /);
    const verdict = error ? error.slice("error: ".length).trim().slice(0, 80) : last(/static checks passed/) ? "passed" : "";
    return [verdict, missing ? `${missing} uncited contracts (warning)` : ""].filter(Boolean).join("; ");
  }
  if (step.group === "difftest") {
    const s = last(/: \d+ regressions and \d+ generated cases/);
    const m = s && /(\d+) agree, (\d+) differ(.*)$/.exec(s);
    return m ? `agree ${m[1]}, differ ${m[2]}${m[3]!.replace(/\s*\(seed[^)]*\)/, "")}`.trim() : (lines.find((l) => /reuse|recorded/i.test(l))?.trim().slice(0, 70) ?? "");
  }
  if (step.name === "binary_check") {
    const s = last(/runs through the binary/);
    const m = s && /^(\d+) runs .*?, (\d+) differ/.exec(s);
    return m ? `runs ${m[1]}, differ ${m[2]}` : "";
  }
  if (step.name === "julia_tests") {
    const tally = lines.map((l) => /^(\w+)\t(\d+)$/.exec(l)).filter((m) => m !== null).map((m) => `${m![1]} ${m![2]}`);
    const failed = lines.filter((l) => l.startsWith("FAIL ")).length;
    if (tally.length) return `${tally.join(", ")}${failed ? `; ${failed} FAIL` : ""}`;
  }
  const tail = [...lines].reverse().find((l) => l.trim() !== "");
  return tail ? tail.trim().slice(0, 70) : "";
}

/** The table: a line per step, then each failed step's first failing lines. */
export function table(results: Result[], label: string, seconds: number, dir: string): string[] {
  const failed = results.filter((r) => r.status === "fail");
  const width = Math.max(4, ...results.map((r) => r.step.name.length));
  const out = [`layer_check ${label}: ${failed.length ? `${failed.length} FAIL` : "all pass"} in ${seconds.toFixed(0)} s; logs ${dir}`];
  for (const r of results) {
    out.push(`  ${r.step.name.padEnd(width)}  ${r.status.padEnd(4)}  ${`${r.seconds.toFixed(0)}s`.padStart(5)}  ${r.counts}`);
  }
  for (const r of failed) {
    out.push(`-- ${r.step.name} (${r.log}):`);
    for (const l of r.first) out.push(`   ${l.length > 160 ? `${l.slice(0, 159)}…` : l}`);
  }
  return out;
}

/** Runs one step, its output to `log`; the result. */
function run(step: Step, log: string, keep: number): Promise<Result> {
  const started = performance.now();
  return new Promise((resolve) => {
    const file = createWriteStream(log);
    const child = spawn(step.argv[0]!, step.argv.slice(1), { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] });
    child.stdout.pipe(file, { end: false });
    child.stderr.pipe(file, { end: false });
    const done = (status: number) => file.end(() => {
      const text = readFileSync(log, "utf8");
      const seconds = (performance.now() - started) / 1000;
      const ok = status === 0;
      const c = counts(step, text);
      const lines = strip(text).split("\n");
      const first = ok ? [] : (() => {
        const f = filter(lines, keep).kept;
        return f.length ? f : lines.filter((l) => l.trim()).slice(-keep);
      })();
      resolve({ step, status: ok ? (/warning\)$/.test(c) ? "warn" : "pass") : "fail", seconds, counts: ok ? c : `${c}${c ? "; " : ""}exit ${status}`, first, log });
    });
    child.on("error", (e) => { file.write(`layer_check: ${e.message}\n`); done(127); });
    child.on("close", (code, signal) => done(code ?? (signal ? 128 : 1)));
  });
}

const skipped = (step: Step, why: string): Result => ({ step, status: "skip", seconds: 0, counts: why, first: [], log: "" });

/** Runs `chosen` steps: bazel beside static, then, at the same time, the difftests two at a time and
 * each other step (#3565). */
export async function runAll(chosenSteps: Step[], dir: string, keep: number, runner = run): Promise<Result[]> {
  const logOf = (s: Step) => join(dir, `${s.name.replace(/[^\w.-]+/g, "_")}.log`);
  const by = new Map<string, Result>();
  const first = chosenSteps.filter((s) => s.after === null);
  await Promise.all(first.map(async (s) => by.set(s.name, await runner(s, logOf(s), keep))));
  const built = by.get("bazel");
  const blocked = built !== undefined && built.status === "fail";
  const later = chosenSteps.filter((s) => s.after !== null);
  const diffs = later.filter((s) => s.group === "difftest");
  const queue = [...diffs];
  const lane = async () => {
    for (let s = queue.shift(); s; s = queue.shift()) by.set(s.name, blocked ? skipped(s, "bazel failed") : await runner(s, logOf(s), keep));
  };
  const lanes = [lane(), lane()];
  const beside = later.filter((x) => x.group !== "difftest").map(async (s) => by.set(s.name, blocked ? skipped(s, "bazel failed") : await runner(s, logOf(s), keep)));
  await Promise.all([...lanes, ...beside]);
  return chosenSteps.map((s) => by.get(s.name)!);
}

const lines = (argv: string[]) => (spawnSync(argv[0]!, argv.slice(1), { cwd: ROOT, encoding: "utf8" }).stdout ?? "").split("\n").filter(Boolean);

/** Bazel's answer to a query, which takes no slot; null if it fails. */
function query(expression: string, output: string): string | null {
  const r = spawnSync("bazel", ["query", expression, `--output=${output}`], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
  return r.status === 0 ? r.stdout : null;
}

/** Whether one of a crate's sources, by label, has a test. */
const hasTests = (srcs: string[]) => srcs.some((l) => {
  try { return hasTest(readFileSync(join(ROOT, l.replace(/^\/\//, "").replace(":", "/")), "utf8")); } catch { return hasTest(null); }
});

export async function main(argv: string[], out: (s: string) => void = (s) => process.stdout.write(s), ask = query): Promise<number> {
  let crates: string[] = [], only: string[] = [], skip: string[] = [], fuzz = 500, keep = 8, plan = false;
  const list = (s: string | undefined) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--crates") crates = list(argv[++i]);
    else if (a === "--only") only = list(argv[++i]);
    else if (a === "--skip") skip = list(argv[++i]);
    else if (a === "--fuzz") fuzz = Number(argv[++i]);
    else if (a === "--keep") keep = Number(argv[++i]);
    else if (a === "--plan") plan = true;
    else { process.stderr.write(`${USAGE}\n`); return 2; }
  }
  if (!crates.length || !Number.isInteger(fuzz) || fuzz < 0 || !Number.isInteger(keep) || keep < 1) { process.stderr.write(`${USAGE}\n`); return 2; }
  const dirs = new Map(lines(["bun", "tools/typescript/src/crate_dirs.ts", "--all"]).map((l) => l.split(/\s+/) as [string, string]));
  const unknown = crates.filter((c) => !dirs.has(c));
  if (unknown.length) { process.stderr.write(`layer_check: no crate ${unknown.join(", ")} (crate_dirs.ts --all lists them)\n`); return 2; }
  const memoryCap = spawnSync("sh", ["-c", "command -v systemd-run"]).status === 0;
  const all = steps(crates, dirs, lines(["bun", "tools/typescript/src/difftest.ts", "--crates"]), fuzz, memoryCap);
  const picked = withBinary(all.filter((s) => chosen(s, only, skip)), skip)
    .map((s) => s.group === "bazel" ? { ...s, argv: proveOnce(s.argv, ask, hasTests) } : s);
  if (plan) {
    out(`${picked.map((s) => `${s.name}${s.after ? ` (after ${s.after})` : ""}: ${s.argv.join(" ")}`).join("\n")}\n`);
    return 0;
  }
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..*/, "");
  const dir = join(ROOT, "build", "layer_check", stamp);
  mkdirSync(dir, { recursive: true });
  const started = performance.now();
  const results = await runAll(picked, dir, keep);
  const head = lines(["git", "rev-parse", "--short", "HEAD"])[0] ?? "?";
  out(`${table(results, `${crates.join(",")} @ ${head}`, (performance.now() - started) / 1000, dir).join("\n")}\n`);
  return results.some((r) => r.status === "fail") ? 1 : 0;
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
