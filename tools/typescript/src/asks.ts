#!/usr/bin/env bun
/**
 * How often a pass that asks first may run (#4425): `asks`' answer for each top-level statement of the conformance
 * programs, and each reason for a no, ranked. See DOC.
 *
 * Tests: `asks.test.ts` (reading the driver's answers, the ranking).
 */
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { writeErr, writeOut } from "../lib/output.ts";
import { ROOT, splitLines } from "../lib/toolkit.ts";

export const DOC = `How often a pass that asks first may run (#4425).

    bun tools/typescript/src/asks.ts [--json FILE] [DIR]    each \`.jl\` of DIR (tests/conformance/run) through the scan
                                                            driver's \`asks\`, split over the cores: the statements with a
                                                            yes, the sums that go, and each reason for a no with its
                                                            counts and one program

The driver is \`bazel-bin\`'s \`crates/verne/passes/scan/scan_driver_unproved\`: build it first.

\`statements\` counts the statements where a reason stands, \`alone\` those where it is the only one: what a yes for
it would win by itself. A reason in a body that the statement calls has \`in a call\`.`;

const DRIVER = join(ROOT, "bazel-bin/crates/verne/passes/scan/scan_driver_unproved");

export interface Reason {
  kind: string;
  name: string;
  inside: boolean;
}

export interface Statement {
  bodies: number;
  sums: number;
  gone: number;
  other: number;
  reasons: Reason[];
}

/** One program's answer: its statements, and how it ended. */
export interface Answer {
  statements: Statement[];
  end: "ran" | "stopped" | "refused" | "none";
}

/** A line of the driver's. */
export function readAnswer(line: string): Answer {
  if (line === "error" || line === "none" || line === "unknown") return { statements: [], end: "none" };
  const words = line.split(" ").filter((w) => w !== "");
  const last = words.at(-1);
  const end = last === "!" ? "stopped" : last === "?" ? "refused" : "ran";
  if (end !== "ran") words.pop();
  const statements = words.map((w) => {
    const [bodies = "0", sums = "0", gone = "0", other = "0", ...rest] = w.split(",");
    const reasons = rest.map((r) => {
      const [kind = "", name = "-", inside = "0"] = r.split(":");
      return { kind, name: name === "-" ? "" : Buffer.from(name, "hex").toString("utf8"), inside: inside === "1" };
    });
    return { bodies: Number(bodies), sums: Number(sums), gone: Number(gone), other: Number(other), reasons };
  });
  return { statements, end };
}

export interface Row {
  reason: string;
  statements: number;
  alone: number;
  programs: number;
  /** A program where it is the only reason, or else any. */
  example: string;
}

export const reasonText = (r: Reason, named: boolean) => `${r.kind}${named && r.name !== "" ? ` ${r.name}` : ""}${r.inside ? " (in a call)" : ""}`;

/** The reasons over all programs, by the number of statements; `named` tells the functions apart. */
export function rank(answers: Map<string, Answer>, named: boolean): Row[] {
  const rows = new Map<string, Row & { seen: Set<string>; sole: boolean }>();
  for (const [file, a] of answers) {
    a.statements.forEach((s, i) => {
      const texts = new Set(s.reasons.map((r) => reasonText(r, named)));
      for (const reason of texts) {
        const row = rows.get(reason) ?? { reason, statements: 0, alone: 0, programs: 0, example: "", seen: new Set<string>(), sole: false };
        row.statements++;
        row.seen.add(file);
        const sole = texts.size === 1;
        if (sole) row.alone++;
        if (row.example === "" || (sole && !row.sole)) [row.example, row.sole] = [`${file} statement ${i + 1}`, sole];
        rows.set(reason, row);
      }
    });
  }
  return [...rows.values()].map(({ seen, sole: _, ...row }) => ({ ...row, programs: seen.size })).sort((a, b) => b.statements - a.statements || (a.reason < b.reason ? -1 : 1));
}

export function totals(answers: Map<string, Answer>) {
  const all = [...answers.values()].flatMap((a) => a.statements);
  const yes = all.filter((s) => s.reasons.length === 0);
  const sum = (xs: Statement[], f: (s: Statement) => number) => xs.reduce((n, s) => n + f(s), 0);
  const ends = { ran: 0, stopped: 0, refused: 0, none: 0 };
  for (const a of answers.values()) ends[a.end]++;
  return {
    programs: answers.size,
    ends,
    statements: all.length,
    yes: yes.length,
    yes_with_a_call: yes.filter((s) => s.bodies > 0).length,
    programs_all_yes: [...answers.values()].filter((a) => a.statements.length > 0 && a.statements.every((s) => s.reasons.length === 0)).length,
    sums_known: sum(all, (s) => s.sums),
    sums_known_in_yes: sum(yes, (s) => s.sums),
    sums_unused: sum(all, (s) => s.gone),
    sums_gone: sum(yes, (s) => s.gone),
    others_gone: sum(yes, (s) => s.other),
  };
}

/** The driver's answers to `programs`, one process's work. */
function ask(programs: string[]): Promise<string[]> {
  return new Promise((done) => {
    const child = spawn("timeout", ["-k", "5", "300", DRIVER], { stdio: ["pipe", "pipe", "inherit"] });
    const parts: Buffer[] = [];
    child.stdout.on("data", (b: Buffer) => parts.push(b));
    child.on("close", () => done(splitLines(Buffer.concat(parts).toString("utf8"))));
    child.stdin.on("error", () => {});
    child.stdin.end(programs.map((p) => `asks ${readFileSync(p).toString("hex")}\n`).join(""));
  });
}

async function main(args: string[]): Promise<number> {
  const at = args.indexOf("--json");
  const json = at < 0 ? undefined : args.splice(at, 2)[1];
  if (args.length > 1 || args[0]?.startsWith("-")) {
    writeOut(`${DOC}\n`);
    return args[0] === "--help" ? 0 : 2;
  }
  if (!existsSync(DRIVER)) {
    writeErr(`error: no ${DRIVER}: bazel build //crates/verne/passes/scan:scan_driver_unproved\n`);
    return 1;
  }
  const dir = args[0] ?? join(ROOT, "tests/conformance/run");
  const files = readdirSync(dir).filter((f) => f.endsWith(".jl")).sort();
  const n = Math.min(cpus().length, files.length);
  const answers = new Map<string, Answer>();
  let missing = 0;
  await Promise.all(
    Array.from({ length: n }, async (_, k) => {
      const mine = files.filter((_f, i) => i % n === k);
      const got = await ask(mine.map((f) => join(dir, f)));
      // A program that ends the driver, or runs for too long, takes the later ones of its share with it: ask those again, one by one.
      for (const [i, f] of mine.entries()) {
        const line = got[i] ?? (await ask([join(dir, f)]))[0];
        if (line === undefined) {
          missing++;
          writeErr(`no answer: ${f}\n`);
        } else answers.set(f, readAnswer(line));
      }
    }),
  );
  const t = totals(answers);
  writeOut(`${JSON.stringify(t)}\n`);
  const table = (rows: Row[], most: number) => {
    writeOut("statements  alone  programs  reason; an example\n");
    for (const r of rows.slice(0, most)) writeOut(`${String(r.statements).padStart(10)} ${String(r.alone).padStart(6)} ${String(r.programs).padStart(9)}  ${r.reason}; ${r.example}\n`);
  };
  table(rank(answers, false), 100);
  table(rank(answers, true), 40);
  if (json !== undefined) writeFileSync(json, JSON.stringify(Object.fromEntries(answers), null, 1));
  return missing === 0 ? 0 : 1;
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
