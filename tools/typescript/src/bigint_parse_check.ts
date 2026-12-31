/**
 * Check the fixed decimal BigInt corpus against case 0008's grammar (#4052).
 *
 *     bun tools/typescript/src/bigint_parse_check.ts --plain JULIA --patched PATCHED_JULIA \
 *       --driver bazel-bin/tests/drivers/bigint/bigint_driver \
 *       --verne bazel-bin/crates/verne/cli/verne/verne
 *
 * Supply each engine to check. See tests/difftest/bigint/README.md for the corpus and profiles.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { Exit, referenceFlags, ROOT } from "../lib/toolkit.ts";

const CORPUS = join(ROOT, "tests/difftest/bigint/parse.tsv");
const GROUPS = ["sign", "space"] as const;
type Group = typeof GROUPS[number];
const COUNTS: Record<Group, number> = { sign: 70, space: 15 };
type Case = { group: Group; text: string; grammar: string; rc2: string };
const ANSWER = /^(?:nothing|0|-?[1-9][0-9]*)$/;

const ENGINES = ["plain", "patched", "driver", "verne"] as const;
type Engine = typeof ENGINES[number];
const USAGE = "usage: bigint_parse_check.ts [--plain JULIA] [--patched JULIA] [--driver DRIVER] [--verne VERNE]";
const LABELS: Record<Engine, string> = {
  plain: "Plain Julia",
  patched: "Patched Julia",
  driver: "Verne from_text",
  verne: "Verne tryparse",
};

export function readCases(): Case[] {
  const cases: Case[] = [];
  const seen = new Set<string>();
  for (const [index, line] of readFileSync(CORPUS, "utf8").split("\n").entries()) {
    if (line === "" || line.startsWith("#")) continue;
    const [group, encoded = "null", grammar = "", plain = "", extra] = line.split("\t");
    const text: unknown = JSON.parse(encoded);
    const rc2 = plain === "same" ? grammar : plain;
    if ((group !== "sign" && group !== "space") || typeof text !== "string" ||
        extra !== undefined || !ANSWER.test(grammar) || !ANSWER.test(rc2)) {
      throw new Exit(`invalid corpus row ${index + 1}: ${line}`);
    }
    if (seen.has(text)) throw new Exit(`duplicate corpus input: ${encoded}`);
    seen.add(text);
    cases.push({ group, text, grammar, rc2 });
  }
  for (const group of GROUPS) {
    if (cases.filter(entry => entry.group === group).length !== COUNTS[group]) {
      throw new Exit(`expected ${COUNTS[group]} ${group} inputs in ${CORPUS}`);
    }
  }
  return cases;
}

export function juliaProgram(cases: Case[]): string {
  return cases.map(({ text }) => `println(tryparse(BigInt, ${JSON.stringify(text)}))\n`).join("");
}

export function driverInput(cases: Case[]): string {
  // The driver reads both arguments in hex. The first operand's magnitude is the text's bytes.
  return cases.map(({ text }) => `fromtext ${Buffer.from(text).toString("hex") || "0"} a\n`).join("");
}

function printed(answer: string, engine: Engine): string {
  if (engine !== "driver") return answer;
  return answer === "nothing" ? "none" : BigInt(answer).toString(16);
}

export function compareAnswers(cases: Case[], stdout: string, engine: Engine, label = LABELS[engine]) {
  const lines = stdout.split("\n");
  if (lines.length !== cases.length + 1 || lines.pop() !== "") {
    throw new Exit(`${label}: expected ${cases.length} newline-terminated answer lines`);
  }
  const problems: string[] = [];
  const summaries: string[] = [];
  for (const group of GROUPS) {
    let right = 0;
    const wrong: string[] = [];
    for (const [index, entry] of cases.entries()) {
      if (entry.group !== group) continue;
      const actual = lines[index];
      const grammar = printed(entry.grammar, engine);
      const expected = engine === "plain" ? entry.rc2 : grammar;
      if (actual === grammar) right++;
      else wrong.push(JSON.stringify(entry.text));
      if (actual !== expected) {
        problems.push(`${label} ${JSON.stringify(entry.text)}: expected ${expected}, got ${JSON.stringify(actual)}`);
      }
    }
    summaries.push(`${label}, ${group}: ${right} right, ${wrong.length} wrong${wrong.length > 0 ? ` (${wrong.join(", ")})` : ""}`);
  }
  return { summaries, problems };
}

function run(engine: Engine, binary: string, label: string, file: string, recursion: boolean, input: string): string {
  const isJulia = engine === "plain" || engine === "patched";
  const command = isJulia ? join(ROOT, "tools/shell/probe.sh") : binary;
  const env = { ...process.env };
  delete env.JULIA_USE_FLISP_LOWERING;
  delete env.JULIA_PROJECT;
  delete env.JULIA_LOAD_PATH;
  delete env.VERNE_DEV;
  const args = isJulia
    ? ["--mem", "1G", binary, ...referenceFlags(), "--threads=1", file]
    : engine === "driver" ? [] : recursion ? ["--recursion", file] : [file];
  const done = spawnSync(command, args, { encoding: "utf8", input, env, timeout: 60_000 });
  if (done.error) throw new Exit(`${label}: ${done.error.message}`);
  if (done.status !== 0 || done.stderr !== "") {
    throw new Exit(`${label} (${binary}): ${done.signal ?? `exit ${done.status}`}\n${done.stderr.trimEnd()}`);
  }
  return done.stdout;
}

function main(args: string[]): number {
  let values;
  try {
    ({ values } = parseArgs({
      args,
      options: {
        plain: { type: "string" },
        patched: { type: "string" },
        driver: { type: "string" },
        verne: { type: "string" },
        help: { type: "boolean", short: "h" },
      },
    }));
  } catch (error) {
    throw new Exit(`${error instanceof Error ? error.message : error}\n${USAGE}`, 2);
  }
  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  if (ENGINES.every(engine => !values[engine])) throw new Exit(USAGE, 2);

  const cases = readCases();
  const dir = mkdtempSync(join(tmpdir(), "verne-bigint-parse-"));
  try {
    const file = join(dir, "parse.jl");
    writeFileSync(file, juliaProgram(cases));
    let failed = false;
    for (const engine of ENGINES) {
      const binary = values[engine];
      if (!binary) continue;
      for (const recursion of engine === "verne" ? [false, true] : [false]) {
        const label = LABELS[engine] + (recursion ? " --recursion" : "");
        try {
          const stdout = run(engine, binary, label, file, recursion, engine === "driver" ? driverInput(cases) : "");
          const { summaries, problems } = compareAnswers(cases, stdout, engine, label);
          for (const summary of summaries) console.log(summary);
          for (const problem of problems) console.error(problem);
          failed ||= problems.length > 0;
        } catch (error) {
          if (!(error instanceof Exit)) throw error;
          console.error(error.message);
          failed = true;
        }
      }
    }
    return failed ? 1 : 0;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    if (!(error instanceof Exit)) throw error;
    console.error(error.message);
    process.exitCode = error.status;
  }
}
