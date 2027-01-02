#!/usr/bin/env bun
/**
 * How much of Base's own source Verne takes, file by file (#4424): every top-level statement of the reference
 * Julia's `base/`, in the order in which Base loads them (`tools/julia/base_statements.jl`), run as Base's after
 * the small prelude and the statements before it (`lower_driver_unproved`'s `base`). A statement that Verne
 * refuses is left out, with its reason, and the next ones go on without it.
 *
 *     bun tools/typescript/src/base_files.ts [OPTIONS] [FILE.jl...]
 *
 *     --list FILE     write one line for each statement: where, its names, its methods, and the answer
 *     --reasons       the reasons of the refusals too, the most frequent first
 *     --write         write what went in to `crates/verne/lower/prelude/files.jl`, each block pinned to its lines
 *     --driver PATH   the driver to ask (default: the one that Bazel built)
 *
 * With no files: all that `FILES` names. `all` is every file that Base loads. Build the driver first:
 * `bazel build //crates/verne/lower/driver:lower_driver_unproved` (`renew.ts` does, and then runs this).
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/toolkit.ts";
import { cratePath } from "../lib/crate_dirs.ts";
import { blocks, FILES as WHOLE, FILES_DIR, joinPieces, MAX_FILE_BYTES, partsOf, preludeBytes, sysFrom } from "./prelude.ts";

/** The files that need no feature of the language that Verne lacks, by and large. */
export const FILES = [
  "essentials.jl", "generator.jl", "promotion.jl", "tuple.jl", "pair.jl", "traits.jl", "range.jl", "error.jl", "bool.jl", "number.jl",
  "int.jl", "operators.jl", "refvalue.jl", "rounding.jl", "float.jl", "checked.jl", "indices.jl", "ntuple.jl", "iterators.jl",
  "namedtuple.jl", "anyall.jl", "ordering.jl", "char.jl", "strings/basic.jl", "hashing.jl", "div.jl", "twiceprecision.jl", "complex.jl",
  "rational.jl", "reduce.jl", "some.jl", "missing.jl", "intfuncs.jl", "floatfuncs.jl", "math.jl", "special/exp.jl",
  "special/hyperbolic.jl", "special/trig.jl", "special/rem_pio2.jl", "special/log.jl", "fastmath.jl", "combinatorics.jl", "irrationals.jl",
  "mathconstants.jl", "deprecated.jl",
];

/** Statements that define nothing a program could call: names made public, modules made known, docstrings. */
const QUIET = new Set(["using", "import", "export", "public", "@doc", "Identifier", ".", "kw", "tuple", "quote", "call"]);

/** Statements left out though they go in: dispatch can't decide the signature yet, so they would stop the calls that
 * another method or a builtin answers now. */
const STOPS: [RegExp, string][] = [
  [/::NamedTuple\s*[,);]/, "dispatch can't decide `::NamedTuple` (R1581)"],
  [/^(@kwdef )?(mutable )?struct \w+\{/, "a struct with parameters goes in by hand, with its printing and its errors looked at (#4641)"],
];

/** Statements said by equations, under an `equal` pin (`prelude.ts`): the machine holds what they define as a value of
 * its own, so running them would make a second one. Base's `:` is the machine's, and `Colon` the name of its type. */
export const EQUAL: { file: string; from: number; to: number; text: string }[] = [
  { file: "essentials.jl", from: 1169, to: 1172, text: "const Colon = typeof(:)\nColon() = (:)\n" },
];

export type Statement = { file: string; from: number; to: number; module: string; kind: string; names: string; methods: number; not: string; needs: string; at: number; made: string };
export type Answer = Statement & { text: string; answer: string };

/** A line of `base_statements.jl`'s. */
export function statement(line: string): Statement {
  const [file, from, to, module, kind, names, methods, not, needs, at, made] = line.split("\t");
  return { file: file!, from: Number(from), to: Number(to), module: module!, kind: kind!, names: names!, methods: Number(methods), not: not!, needs: needs ?? "", at: Number(at ?? 0), made: Buffer.from(made ?? "", "hex").toString("utf8") };
}

/** Whether the prelude holds the statement: whether a pin covers its lines. */
export function held(s: Statement, pins: readonly { rc1: string; from: number; to: number }[]): boolean {
  return pins.some((p) => p.rc1 === `base/${s.file}` && p.from <= s.from && s.to <= p.to);
}

/** The reason of a refusal, without the names in it. */
export function reason(answer: string): string {
  return answer.replace(/^thrown /, "");
}

function julia(script: string): string {
  const r = spawnSync(join(ROOT, "tools/shell/julia_probe.sh"), [script], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout;
}

const BASE_DIR = () => {
  const r = spawnSync(join(ROOT, "tools/shell/julia_probe.sh"), ["--bindir"], { encoding: "utf8" });
  return join(r.stdout.trim(), "../share/julia/base");
};

function ask(driver: string, texts: string[]): string[] {
  const input = texts.map((t) => `base ${Buffer.from(t, "utf8").toString("hex")}\n`).join("");
  const r = spawnSync(driver, [], { input, encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`${driver}: ${r.status} ${r.signal} ${r.stderr.slice(0, 400)}`);
  return r.stdout.trimEnd().split("\n");
}

function main(argv: string[]): number {
  const names: string[] = [];
  let list = "", driver = join(ROOT, "bazel-bin/crates/verne/lower/driver/lower_driver_unproved"), reasons = false, write = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--list") list = argv[++i]!;
    else if (argv[i] === "--driver") driver = argv[++i]!;
    else if (argv[i] === "--reasons") reasons = true;
    else if (argv[i] === "--write") write = true;
    else names.push(argv[i]!);
  }
  const files = names.length === 0 ? new Set(FILES) : names.includes("all") ? null : new Set(names);
  const own = partsOf().parts.filter((p) => !p.path.startsWith(`${FILES_DIR}/`));
  const pins = own.flatMap((p) => blocks(p.path, Buffer.from(p.bytes).toString("utf8")).blocks);
  const all = julia("tools/julia/base_statements.jl").trimEnd().split("\n").map(statement);
  const base = BASE_DIR();
  const source = new Map<string, string[]>();
  const text = (s: Statement) => {
    if (!source.has(s.file)) source.set(s.file, readFileSync(join(base, s.file), "utf8").split("\n"));
    return source.get(s.file)!.slice(s.from - 1, s.to).join("\n") + "\n";
  };
  const todo: Answer[] = [];
  const out: Answer[] = [];
  for (const s of all) {
    if (files !== null && !files.has(s.file)) continue;
    if (QUIET.has(s.kind)) continue;
    const e = EQUAL.find((x) => x.file === s.file && x.from <= s.from && s.to <= x.to);
    const a: Answer = e !== undefined && s.from === e.from ? { ...s, to: e.to, kind: "equal", text: e.text, answer: "" }
      : { ...s, text: s.kind === "made" ? s.made + "\n" : text(s), answer: "" };
    out.push(a);
    if (held(s, pins) || (e !== undefined && s.from !== e.from)) a.answer = "held";
    else if (s.not !== "") a.answer = s.not;
    else if (STOPS.some(([r]) => r.test(a.text))) a.answer = STOPS.find(([r]) => r.test(a.text))![1];
    else todo.push(a);
  }
  const first = own.filter((p) => !p.path.includes("/Sys/")).map((p) => Buffer.from(p.bytes).toString("utf8"));
  const got = ask(driver, [...first, ...todo.map((t) => (t.needs === "" ? "" : t.needs + "\n") + t.text)]);
  first.forEach((_, i) => { if (got[i] !== "ok") throw new Error(`the prelude itself: ${own[i]!.path}: ${got[i]}`); });
  todo.forEach((t, i) => (t.answer = got[first.length + i]!));
  table(out);
  if (reasons) ranking(out);
  if (list !== "") writeFileSync(list, out.map((a) => [`${a.file}:${a.from}-${a.to}`, a.module, a.kind, a.names, a.methods, a.answer].join("\t")).join("\n") + "\n");
  if (write) blocksOut(out);
  return 0;
}

/** The table: a line for each file. */
function table(out: Answer[]): void {
  console.log("| file | statements | held | go in | left out | rc2's methods | held | go in |");
  console.log("|---|--:|--:|--:|--:|--:|--:|--:|");
  const row = (name: string, as: Answer[]) => {
    const n = (f: (a: Answer) => boolean) => as.filter(f);
    const m = (xs: Answer[]) => xs.reduce((k, a) => k + a.methods, 0);
    const h = n((a) => a.answer === "held"), ok = n((a) => a.answer === "ok");
    console.log(`| ${name} | ${as.length} | ${h.length} | ${ok.length} | ${as.length - h.length - ok.length} | ${m(as)} | ${m(h)} | ${m(ok)} |`);
  };
  for (const f of new Set(out.map((a) => a.file))) row(`\`${f}\``, out.filter((a) => a.file === f));
  row("all", out);
}

/** The refusals, the most frequent first: how many statements, how many of rc2's methods, and an example. */
function ranking(out: Answer[]): void {
  const by = new Map<string, Answer[]>();
  for (const a of out) if (a.answer !== "ok" && a.answer !== "held") by.set(reason(a.answer), [...(by.get(reason(a.answer)) ?? []), a]);
  console.log("\n| why | statements | methods | the first |");
  console.log("|---|--:|--:|---|");
  for (const [k, as] of [...by].sort((x, y) => y[1].length - x[1].length)) {
    console.log(`| ${k} | ${as.length} | ${as.reduce((n, a) => n + a.methods, 0)} | \`${as[0]!.file}:${as[0]!.from}\` ${as[0]!.names} |`);
  }
}

/** What went in, as the pieces of `files.jl`: a number for the order, the file's name, and each under the limit, but for one
 * long block by itself. */
function blocksOut(out: Answer[]): void {
  const head = "# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.\n# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.\n";
  const pieces: { name: string; text: string }[] = [];
  let cur = "", text = "", end = 0;
  const close = () => {
    if (text !== "") pieces.push({ name: `${String(pieces.length + 1).padStart(3, "0")}_${cur.replace(/\.jl$/, "").replace(/\W/g, "_")}.jl`, text: head + text });
    text = "";
  };
  for (const a of out.filter((x) => x.answer === "ok")) {
    const made = a.kind === "made" ? ` made ${a.at}${a.module === "" ? "" : ` in ${a.module}`}` : a.kind === "equal" ? " equal" : "";
    const block = `\n#@ base/${a.file}:${a.from}-${a.to}${made}\n${a.text}`;
    if (a.file !== cur || Buffer.byteLength(head + text + block) > MAX_FILE_BYTES) { close(); cur = a.file; }
    text += block;
    end++;
  }
  close();
  writeFileSync(join(ROOT, WHOLE), joinPieces(pieces));
  console.log(`\n${end} blocks in ${pieces.length} pieces of ${WHOLE}`);
}

if (import.meta.main) process.exit(main(Bun.argv.slice(2)));
