#!/usr/bin/env bun
/**
 * How much of Base's own source Verne takes, file by file (#4424): every top-level statement of the reference
 * Julia's `base/`, in the order in which Base loads them (`tools/julia/base_statements.jl`), run as Base's after
 * the small prelude and the statements before it (`lower_driver_unproved`'s `base`). A statement that Verne
 * refuses is left out, with its reason, and the next ones go on without it. Of a method whose body it refuses, the
 * signature goes in alone (#2061), with a body that refuses the call (`tools/julia/base_signatures.jl`): dispatch weighs
 * it as the reference does, and the answer in the list is `signature`.
 *
 *     bun tools/typescript/src/base_files.ts [OPTIONS] [FILE.jl...]
 *
 *     --list FILE     write one line for each statement: where, its names, its methods, and the answer
 *     --reasons       the reasons of the refusals too, the most frequent first
 *     --write         write what went in to `crates/verne/lower/prelude/files/`, each block pinned to its lines
 *     --driver PATH   the driver to ask (default: the one that Bazel built)
 *
 * With no files: all that `FILES` names. `all` is every file that Base loads. Build the driver first:
 * `bazel build //crates/verne/lower/driver:lower_driver_unproved`.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "../lib/toolkit.ts";
import { cratePath } from "../lib/crate_dirs.ts";
import { blocks, MAX_FILE_BYTES, partsOf, preludeBytes, sysFrom } from "./prelude.ts";

/** The files that need no feature of the language that Verne lacks, by and large. */
export const FILES = [
  "essentials.jl", "generator.jl", "promotion.jl", "tuple.jl", "pair.jl", "traits.jl", "range.jl", "error.jl", "bool.jl", "number.jl",
  "int.jl", "operators.jl", "refvalue.jl", "rounding.jl", "float.jl", "checked.jl", "indices.jl", "genericmemory.jl", "array.jl", "abstractarray.jl", "ntuple.jl", "iterators.jl",
  "namedtuple.jl", "anyall.jl", "ordering.jl", "char.jl", "strings/basic.jl", "hashing.jl", "div.jl", "twiceprecision.jl", "complex.jl",
  "rational.jl", "reduce.jl", "some.jl", "missing.jl", "intfuncs.jl", "floatfuncs.jl", "math.jl", "special/exp.jl",
  "special/hyperbolic.jl", "special/trig.jl", "special/rem_pio2.jl", "special/log.jl", "fastmath.jl", "combinatorics.jl", "irrationals.jl",
  "mathconstants.jl", "deprecated.jl",
  "abstractset.jl", "abstractdict.jl", "iddict.jl", "idset.jl", "bitarray.jl", "bitset.jl", "subarray.jl", "views.jl", "multinverses.jl",
  "abstractarraymath.jl", "arraymath.jl", "slicearray.jl", "simdloop.jl", "reshapedarray.jl", "reinterpretarray.jl", "dict.jl", "set.jl",
  "multidimensional.jl", "broadcast.jl", "reducedim.jl", "accumulate.jl", "permuteddimsarray.jl", "sort.jl", "strings/string.jl",
  "strings/substring.jl", "cartesian.jl", "parsers/Parsers.jl", "parse.jl", "baseext.jl",
];

/** Statements that define nothing a program could call: names made public, modules made known, docstrings. */
const QUIET = new Set(["using", "import", "export", "public", "@doc", "Identifier", ".", "kw", "tuple", "quote", "call"]);

/** Statements left out though they go in: dispatch can't decide their signature yet, so they would stop the calls
 * that another method or a builtin answers now. */
const STOPS: [RegExp, string][] = [
  [/::NamedTuple\s*[,);]/, "dispatch can't decide `::NamedTuple` (R1581)"],
];

export type Statement = { file: string; from: number; to: number; module: string; kind: string; names: string; methods: number; not: string; needs: string; at: number; made: string };
export type Answer = Statement & { text: string; answer: string; signature?: string };

/** The kinds of statements that may define one method, whose signature can go in alone. */
const METHODS = new Set(["function", "=", "made", "@inline", "@noinline", "@propagate_inbounds", "@constprop", "@assume_effects"]);
/** A refusal of a name that isn't there yet: one that another signature may bind. */
const UNBOUND = /Unbound|UndefVar/;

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

function julia(...script: string[]): string {
  const r = spawnSync(join(ROOT, "tools/shell/julia_probe.sh"), script, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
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

/** The signature of each text that defines one method, with the body that refuses; empty for any other. */
function signatures(texts: string[]): string[] {
  const dir = mkdtempSync(join(tmpdir(), "base-files-"));
  try {
    writeFileSync(join(dir, "texts"), texts.map((t) => Buffer.from(t, "utf8").toString("hex") + "\n").join(""));
    return julia("tools/julia/base_signatures.jl", join(dir, "texts")).split("\n").slice(0, texts.length).map((h) => Buffer.from(h, "hex").toString("utf8"));
  } finally {
    rmSync(dir, { recursive: true });
  }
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
  const dir = `${cratePath("lower")}/prelude/files`;
  const own = partsOf().parts.filter((p) => !p.path.startsWith(`${dir}/`));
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
    const a: Answer = { ...s, text: s.kind === "made" ? s.made + "\n" : text(s), answer: "" };
    out.push(a);
    if (held(s, pins)) a.answer = "held";
    else if (s.not !== "") a.answer = s.not;
    else if (STOPS.some(([r]) => r.test(a.text))) a.answer = STOPS.find(([r]) => r.test(a.text))![1];
    else todo.push(a);
  }
  const first = own.filter((p) => !p.path.includes("/Sys/")).map((p) => Buffer.from(p.bytes).toString("utf8"));
  const run = (texts: string[]): string[] => {
    const got = ask(driver, [...first, ...todo.map((t, i) => (t.needs === "" ? "" : t.needs + "\n") + texts[i]!)]);
    first.forEach((_, i) => { if (got[i] !== "ok") throw new Error(`the prelude itself: ${own[i]!.path}: ${got[i]}`); });
    return got.slice(first.length);
  };
  // The bodies first; then the signature in place of each that was refused, but for one that lacks a name, which a
  // signature may bind; then the signature of each of those that is still refused.
  const sigs = signatures(todo.map((t) => (METHODS.has(t.kind) ? t.text : "")));
  const texts = todo.map((t) => t.text);
  let got = run(texts);
  todo.forEach((t, i) => (t.answer = got[i]!));
  const taken = new Set<number>();
  for (const late of [false, true]) {
    todo.forEach((t, i) => {
      if (got[i] === "ok" || taken.has(i) || sigs[i] === "" || (!late && UNBOUND.test(got[i]!))) return;
      texts[i] = sigs[i]! + "\n";
      taken.add(i);
    });
    got = run(texts);
  }
  todo.forEach((t, i) => {
    if (got[i] !== "ok") return;
    if (taken.has(i)) t.signature = texts[i];
    else t.answer = "ok";
  });
  table(out);
  if (reasons) ranking(out);
  if (list !== "") writeFileSync(list, out.map((a) => [`${a.file}:${a.from}-${a.to}`, a.module, a.kind, a.names, a.methods, a.signature === undefined ? a.answer : `signature ${a.answer}`].join("\t")).join("\n") + "\n");
  if (write) blocksOut(dir, out);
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

/** What went in, as the prelude's files: a number for the order, the file's name, and pieces under the limit. */
function blocksOut(dir: string, out: Answer[]): void {
  rmSync(join(ROOT, dir), { recursive: true, force: true });
  mkdirSync(join(ROOT, dir), { recursive: true });
  const head = "# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.\n# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.\n";
  let k = 0, cur = "", text = "", end = 0;
  const close = () => {
    if (text !== "") writeFileSync(join(ROOT, dir, `${String(++k).padStart(3, "0")}_${cur.replace(/\.jl$/, "").replace(/\W/g, "_")}.jl`), head + text);
    text = "";
  };
  for (const a of out.filter((x) => x.answer === "ok" || x.signature !== undefined)) {
    const made = a.kind === "made" ? ` made ${a.at}${a.module === "" ? "" : ` in ${a.module}`}` : "";
    const block = `\n#@ base/${a.file}:${a.from}-${a.to}${made}${a.signature === undefined ? "" : " signature"}\n${a.signature ?? a.text}`;
    if (a.file !== cur || Buffer.byteLength(head + text + block) > MAX_FILE_BYTES) { close(); cur = a.file; }
    text += block;
    end++;
  }
  close();
  console.log(`\n${end} blocks in ${k} files under ${dir}`);
}

if (import.meta.main) process.exit(main(Bun.argv.slice(2)));
