#!/usr/bin/env bun
/**
 * Differential testing of a crate against Julia (ported from `tools/python/difftest.py`, #1948):
 * generated operations go through the crate's driver and through Julia, and the results must agree.
 *
 *     bun tools/typescript/src/difftest.ts nat                       the regressions, then 1000 generated cases, seed 1
 *     bun tools/typescript/src/difftest.ts nat --fuzz 20000 --seed 7
 *     bun tools/typescript/src/difftest.ts nat --only mul            only some operations
 *     bun tools/typescript/src/difftest.ts nat --replay '3 1 0 2'    one case, from its stream of choices
 *     bun tools/typescript/src/difftest.ts nat --save                keep each shrunk failure as a regression
 *     bun tools/typescript/src/difftest.ts base --only fpow --fuzz 1000000 --chunk 20000    a long run of quick cases
 *     bun tools/typescript/src/difftest.ts types --case-timeout 5    report a case the driver takes over 5 s on as too slow
 *     bun tools/typescript/src/difftest.ts types --only subinner --tally    count the answers by operation, and what
 *                                                       Julia said where the driver refused
 *     bun tools/typescript/src/difftest.ts types --only subarm --refusals yes    also list the refusals where Julia
 *                                                       said yes, each case decoded where a decoder is known
 *     bun tools/typescript/src/difftest.ts --crates      every crate with a difftest, a line each
 *     bun tools/typescript/src/difftest.ts nat --fuzz 5000 --reuse   report the pass recorded for the same cases,
 *                                                       driver, oracle and engine, if there is one (#2253)
 *
 * Each crate has a driver (a Rattle binary that reads `op a b ...` lines with operands in hex), and an
 * operation table for Julia, `tools/julia/difftest/CRATE.jl`. The regressions in
 * tests/difftest/CRATE/regressions.txt run every time.
 *
 * Cases are made as `crates/rattle/check` makes them (docs/design/testing.md): generators draw from a
 * stream of choices, and the stream is the case. A failure is shrunk by shrinking its stream, so no kind
 * of operand needs a shrinker of its own, and a shrunk case is always one the generators can make. A
 * failure is printed as its operation line and its stream, which `--replay` runs again. Regressions are
 * kept as operation lines, which stay the same when a generator changes and a stream would mean
 * something else.
 *
 * This file is the engine: running the driver and Julia, comparing, shrinking, the command. The
 * generators are `lib/difftest_gens/`'s, a module for each crate (#1971; all ported from Python's, the
 * last in #1995), and the engine asks them for the generated cases (`fuzz N SEED`) and for the case
 * each stream makes (`make`, for `--replay` and shrinking). To a case, the engine is its operation line.
 *
 * `--reuse` (#2253, `lib/reuse.ts`): a run's verdict is a function of the case lines it sends, the
 * driver binary, the oracle and the engine, so a pass is recorded under the hash of those (`reuseKey`),
 * and a later run with the same hash prints the recorded line, marked `reused`, and runs nothing. A
 * failure is never recorded. Presubmit passes it; the cases are still generated every time, since they
 * are part of the key.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { constants } from "node:os";
import { dirname, join } from "node:path";
import { cratePath } from "../lib/crate_dirs.ts";
import { writeErr, writeOut } from "../lib/output.ts";
import { pyText, textLines } from "../lib/pipes.ts";
import { juliaCommand, ROOT, SPACE, splitLines } from "../lib/toolkit.ts";
import { Choices, irPrograms, type Crate as TsCrate, CRATES as TS_CRATES, fuzz as fuzzCases, made as madeCase } from "../lib/difftest_gens/index.ts";
import { PyRandom } from "../lib/pyrandom.ts";
import { changed, fileHash, headCommit, juliaClosure, juliaIdentity, Key, lookup, record, tsClosure } from "../lib/reuse.ts";

// ---- Python's text and numbers

const SPLIT = new RegExp(`${SPACE}+`, "u");

/** Python's `str.split()`. */
export const pySplit = (s: string) => s.split(SPLIT).filter((w) => w !== "");

/** The first `n` code points of `s`, as Python's `s[:n]`. */
const head = (s: string, n: number) => Array.from(s).slice(0, n).join("");

/** The last `n` code points of `s`, as Python's `s[-n:]`. */
const tail = (s: string, n: number) => Array.from(s).slice(-n).join("");

/** Python's `int(word, base)`: a sign, a `0x` prefix for 16, digits with single underscores between. */
export function pyInt(word: string, base: 10 | 16 = 10): bigint {
  const digits = base === 16 ? "[0-9a-fA-F]" : "[0-9]";
  const prefix = base === 16 ? "(?:0[xX]_?)?" : "";
  const m = new RegExp(`^${SPACE}*([+-]?)(${prefix})(${digits}+(?:_${digits}+)*)${SPACE}*$`, "u").exec(word);
  if (m === null) throw new Error(`invalid literal for int() with base ${base}: ${JSON.stringify(word)}`);
  const n = BigInt((base === 16 ? "0x" : "") + (m[3] ?? "").replace(/_/g, ""));
  return m[1] === "-" ? -n : n;
}

/** Python's `format(n, "x")`. */
export const hex = (n: bigint) => n.toString(16);

/** Python's `format(x, "g")`. */
export function formatG(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  if (x === 0) return Object.is(x, -0) ? "-0" : "0";
  const [mantissa, exponent] = x.toExponential(5).split("e");
  const e = Number(exponent);
  const strip = (s: string) => (s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s);
  if (e < -4 || e >= 6) return `${strip(mantissa ?? "")}e${e < 0 ? "-" : "+"}${String(Math.abs(e)).padStart(2, "0")}`;
  return strip(x.toFixed(5 - e));
}

// ---- Cases

/** A case: its operation line, as the driver and Julia read it, and the stream of choices it used. */
export interface Case {
  line: string;
  stream: bigint[];
}

export const showStream = (stream: bigint[]) => stream.map(hex).join(" ");

/** A case's operation: its line's first word. */
const opOf = (line: string) => line.split(" ")[0] ?? "";

/** A crate's driver and operations. */
export interface Crate {
  driver: string;
  binary: string;
  ops: string[];
  /** The operations whose first operand a regression may write by name (#3113), each with its names. */
  names?: Record<string, () => string[]>;
}

/** Every crate's driver and operations, from its module in `lib/difftest_gens/`. */
export function crates(): Record<string, Crate> {
  const table: Record<string, Crate> = {};
  for (const [name, spec] of Object.entries(TS_CRATES)) table[name] = { driver: spec.driver, binary: spec.binary, ops: Object.keys(spec.ops).sort(byCodePoint), ...(spec.names ? { names: spec.names } : {}) };
  return table;
}

/**
 * What a run's verdict is a function of (#2253), as a key: the case lines sent, in order (so the
 * generators, the seed and the regressions count only through them); the driver's bytes; the oracle
 * (`oracle.jl`, the crate's table and the Julia files they name, and the crate's directory, where a
 * table may read data, as eval's reads `builtins.tsv`); the engine (this file and what it imports, less
 * the generators, which count through the cases); the limits that can turn a case into `too slow`; and
 * which Julia and Bun.
 */
export function reuseKey(crate: string, spec: Crate, regressions: string[], generated: string[], caseTimeout: number): Key {
  const oracle = juliaClosure(["tools/julia/difftest/oracle.jl", `tools/julia/difftest/${crate}.jl`]);
  const engine = tsClosure("tools/typescript/src/difftest.ts", (p) => p.startsWith("tools/typescript/lib/difftest_gens/"));
  return new Key()
    .text("crate", crate)
    .text("regressions", regressions.join("\n"))
    .text("generated cases", generated.join("\n"))
    .text("driver", fileHash(spec.binary))
    .files("oracle", oracle)
    .tree("crate directory", cratePath(crate))
    .files("engine", engine)
    .text("case timeout", String(caseTimeout))
    .text("julia", juliaIdentity(juliaCommand()))
    .text("julia environment", Object.entries(process.env).filter(([k]) => k.startsWith("JULIA")).map(([k, v]) => `${k}=${v}`).sort().join("\n"))
    .text("bun", Bun.version);
}

/** A process that answers batches of lines with a line `end` after each answer (`oracle.jl`). */
class Server {
  readonly proc: Bun.Subprocess<"pipe", "pipe", "inherit">;
  readonly readline: () => Promise<string>;

  constructor(command: string[]) {
    this.proc = Bun.spawn(command, { stdin: "pipe", stdout: "pipe", stderr: "inherit" });
    this.readline = textLines(this.proc.stdout);
  }

  send(lines: string[]): void {
    this.proc.stdin.write(lines.map((l) => `${l}\n`).join("") + "end\n");
    void this.proc.stdin.flush();
  }

  close(): void {
    void this.proc.stdin.end();
  }
}

/** A crate's generators (`lib/difftest_gens/`), asked as the Python case server was (#1948). */
export class Generators {
  constructor(
    readonly crate: string,
    readonly only: string[],
  ) {}

  private async ask(requests: string[]): Promise<Case[]> {
    const spec = TS_CRATES[this.crate];
    if (spec === undefined) fail(`error: no difftest generators for crate ${this.crate}`);
    return this.answer(spec, requests);
  }

  /** The requests answered: `fuzz N SEED`, `make STREAM`, `ir N SEED`. */
  private answer(spec: TsCrate, requests: string[]): Case[] {
    const ops = this.only.length ? this.only : Object.keys(spec.ops).sort(byCodePoint);
    return requests.flatMap((request): Case[] => {
      const words = pySplit(request);
      if (words[0] === "fuzz") return fuzzCases(spec, ops, pyInt(words[1] ?? ""), new PyRandom(pyInt(words[2] ?? "")));
      if (words[0] === "make") return [madeCase(spec, ops, new Choices(words.slice(1).map((w) => pyInt(w, 16))))];
      if (words[0] === "ir") return irPrograms(pyInt(words[1] ?? ""), new PyRandom(pyInt(words[2] ?? "")));
      throw new Error(`the ${this.crate} generators can't answer \`${request}\``);
    });
  }

  /** `n` generated cases from seed `seed`. */
  fuzz(n: bigint, seed: bigint): Promise<Case[]> {
    return n > 0n ? this.ask([`fuzz ${n} ${seed}`]) : Promise.resolve([]);
  }

  /** `ir_parity.ts`'s `n` generated programs from seed `seed` (#1967), each as its bytes in hex (the case's `line`). */
  irPrograms(n: bigint, seed: bigint): Promise<Case[]> {
    return n > 0n ? this.ask([`ir ${n} ${seed}`]) : Promise.resolve([]);
  }

  /** The case each stream makes (as words of hex, or numbers). */
  make(streams: (bigint[] | string)[]): Promise<Case[]> {
    if (!streams.length) return Promise.resolve([]);
    return this.ask(streams.map((s) => `make ${typeof s === "string" ? s : showStream(s)}`.trimEnd()));
  }

  /** Nothing to stop: kept for the callers that once stopped the case server. */
  close(): void {}
}

// ---- Running

/** The answer for a case the driver didn't finish in time. */
export const TOO_SLOW = "(too slow)";

/** Cases to a driver process (`--chunk`), and the limits in seconds (`--timeout`, `--case-timeout`). */
export const limits = { chunk: 200, chunkPatience: 60, casePatience: 10 };

/** How long one case may take in Julia, in seconds, before the run stops as hung (the first includes Julia's start). */
export const JULIA_PATIENCE = Number(pyInt(process.env.DIFFTEST_PATIENCE ?? "300"));

/** The status Python's `subprocess` gives a process that ended: its exit code, or minus its signal. */
function status(exitCode: number | null, signalCode: string | number | null): number {
  if (exitCode !== null) return exitCode;
  if (typeof signalCode === "number") return -signalCode;
  return -((constants.signals as Record<string, number>)[signalCode ?? ""] ?? 0);
}

/**
 * The driver's answers, `limits.chunk` cases to a process. A chunk that takes longer than its patience
 * is rerun case by case, and a case that still doesn't finish is answered TOO_SLOW (#622).
 */
export function runDriver(binary: string, lines: string[]): string[] {
  // Python's limit is a deadline checked as the output comes, so a run past it is too slow even where
  // Bun's timer, in whole milliseconds, hasn't fired (`--case-timeout 1e-9`).
  const run = (chunk: string[], limit: number): string[] | null => {
    const start = performance.now();
    const done = Bun.spawnSync([binary], {
      stdin: Buffer.from(chunk.join("\n") + "\n"),
      timeout: Number.isFinite(limit) ? Math.max(Math.ceil(limit * 1000), 1) : undefined,
      killSignal: "SIGKILL",
    });
    if (done.exitedDueToTimeout || performance.now() - start > limit * 1000) return null;
    const code = status(done.exitCode, done.signalCode ?? null);
    if (code !== 0) fail(`error: the driver exited with ${code}: ${tail(pyText(done.stderr), 2000)}`);
    return splitLines(pyText(done.stdout));
  };
  const out: string[] = [];
  for (let at = 0; at < lines.length; at += limits.chunk) {
    const chunk = lines.slice(at, at + limits.chunk);
    let got = run(chunk, limits.chunkPatience);
    if (got === null) {
      got = [];
      for (const text of chunk) got.push(...(run([text], limits.casePatience) ?? [TOO_SLOW]));
    }
    out.push(...got);
  }
  return out;
}

const ORACLES = new Map<string, Server>();

/** Julia's answers, from one process per crate that serves the whole run. */
export async function runJulia(crate: string, lines: string[]): Promise<string[]> {
  let julia = ORACLES.get(crate);
  if (julia === undefined) {
    const oracle = join(ROOT, "tools/julia/difftest/oracle.jl");
    julia = new Server(juliaCommand(oracle, join(ROOT, `tools/julia/difftest/${crate}.jl`)));
    ORACLES.set(crate, julia);
  }
  julia.send(lines);
  const out: string[] = [];
  // Julia has no fuel: a case that never ends would hang the run, so a watchdog stops Julia when one
  // case takes longer than JULIA_PATIENCE.
  let progress = performance.now();
  let hung: number | null = null;
  const proc = julia.proc;
  const watch = setInterval(() => {
    if (proc.exitCode === null && proc.signalCode === null && performance.now() - progress > JULIA_PATIENCE * 1000) {
      hung = out.length;
      proc.kill("SIGKILL");
      clearInterval(watch);
    }
  }, 1000);
  try {
    for (;;) {
      const answer = await julia.readline();
      progress = performance.now();
      if (answer === "") {
        if (hung !== null) {
          fail(`error: julia took over ${JULIA_PATIENCE} s on case ${hung}, which may never end:\n  ${lines[hung]}`);
        }
        fail("error: julia stopped before it answered");
      }
      const text = answer.replace(/\n$/, "");
      if (text === "end") return out;
      out.push(text);
    }
  } finally {
    clearInterval(watch);
  }
}

/** Closes the oracles' input, so that each process ends: at the end of a run. */
export function closeServers(): void {
  for (const julia of ORACLES.values()) julia.close();
}

// ---- Comparing

/** A verdict: null where the driver and Julia agree, or else both answers. */
export type Verdict = [string, string] | null;

/**
 * The operations whose programs may use what verne doesn't support: `types`, which calls types (#1052), and
 * eval's `str`, whose string builtins refuse what they don't have yet; `--tally` counts those by Julia's
 * answer (#2120).
 */
export const MAY_REFUSE = new Set(["types", "str"]);

/**
 * Whether a run's answer, its outcome and what it printed in hex, is a refusal after the start of Julia's output.
 * The drivers write `-` for nothing printed (`put_printed`), which is the start of any output (#2482).
 */
export function stopped(got: string, want: string): boolean {
  const cut = (s: string): [string, string] => {
    const at = s.indexOf(" ");
    const out = at < 0 ? "" : s.slice(at + 1);
    return [at < 0 ? s : s.slice(0, at), out === "-" ? "" : out];
  };
  const [outcome, out] = cut(got);
  return outcome === "Unsupported" && cut(want)[1].startsWith(out);
}

/** Whether a verdict is the driver's running out of time, not a different answer. */
export const slow = (verdict: Verdict) => verdict !== null && verdict[0] === TOO_SLOW;

/** One operation's counts, for `--tally` (#1679), and its refused cases with Julia's answers. */
export interface Counts {
  agree: number;
  differ: number;
  slow: number;
  refused: Map<string, number>;
  cases: [string, string][];
}

export type Tally = Map<string, Counts>;

/** How many of an operation's cases one of the evaluators behind its answer ran, and how many it refused. */
export interface Part {
  op: string;
  name: string;
  ran: number;
  refused: number;
}

/** What a run has counted: refusals for the summary, those of each evaluator behind an answer, and the tally while it is on. */
export const counted = { refused: 0, parts: [] as Part[], tally: null as Tally | null };

/**
 * A driver's answer without its bar. An answer that several evaluators had to agree on may end in ` | NAME ran` or
 * ` | NAME refused`, a pair for each: one that refuses is out of the comparison, so it is counted (#3852).
 */
export function withoutParts(op: string, answer: string): string {
  const m = /^(.*) \|((?: [a-z]+ (?:ran|refused))+)$/.exec(answer);
  if (m === null) return answer;
  const words = (m[2] as string).trim().split(" ");
  for (let i = 0; i < words.length; i += 2) {
    const name = words[i] as string;
    let part = counted.parts.find((p) => p.op === op && p.name === name);
    if (part === undefined) {
      part = { op, name, ran: 0, refused: 0 };
      counted.parts.push(part);
    }
    if (words[i + 1] === "ran") part.ran++;
    else part.refused++;
  }
  return m[1] as string;
}

/** What the summary says of them: `; live: reval refused 0 of 20, eval refused 15 of 20`, or nothing. */
export function showParts(parts: Part[]): string {
  return [...new Set(parts.map((p) => p.op))]
    .map((op) => `; ${op}: ` + parts.filter((p) => p.op === op).map((p) => `${p.name} refused ${p.refused} of ${p.ran + p.refused}`).join(", "))
    .join("");
}

/**
 * For each case, its verdict from the two sides' answers. A driver's `refused` agrees with any answer:
 * verne refusing what it doesn't support is never a wrong answer (#5). So does a program of an operation
 * in `MAY_REFUSE` that stops at `Unsupported`, if what it printed first is what Julia did. Julia's `open`
 * agrees with any answer too: it marks a question Julia leaves undetermined (#1230).
 */
export function verdicts(lines: string[], answers: string[], want: string[]): Verdict[] {
  const got = answers.map((answer, i) => withoutParts(opOf(lines[i] ?? ""), answer));
  if (got.length !== lines.length || want.length !== lines.length) {
    fail(`error: ${lines.length} cases gave ${got.length} answers from the driver and ${want.length} from Julia`);
  }
  lines.forEach((text, i) => {
    if (got[i] === "unknown" || want[i] === "unknown") {
      const side = got[i] === "unknown" ? "the driver" : "Julia";
      fail(`error: ${side} doesn't know the operation in \`${text}\`: the operation tables are out of step`);
    }
  });
  const no = lines.map((text, i) => got[i] === "refused" || (MAY_REFUSE.has(opOf(text)) && stopped(got[i] ?? "", want[i] ?? "")));
  counted.refused += no.filter((n) => n).length;
  const out: Verdict[] = lines.map((_, i) =>
    got[i] === want[i] || no[i] || want[i] === "open" ? null : [got[i] ?? "", want[i] ?? ""],
  );
  const tally = counted.tally;
  if (tally !== null) {
    lines.forEach((text, i) => {
      const op = opOf(text);
      tallyCase(tally, op, want[i] ?? "", no[i] ?? false, out[i] ?? null);
      if (no[i]) tally.get(op)?.cases.push([want[i] ?? "", text]);
    });
  }
  return out;
}

/** The driver's and Julia's verdicts on `cases` of `crate`. */
export async function compare(crate: string, binary: string, cases: Case[]): Promise<Verdict[]> {
  const lines = cases.map((c) => c.line);
  if (!lines.length) return [];
  const got = runDriver(binary, lines);
  const want = await runJulia(crate, lines);
  return verdicts(lines, got, want);
}

// ---- The tally and the refusals

/** Counts one case under its operation: agreeing, too slow, differing, or refused, and a refusal also by Julia's first word. */
export function tallyCase(tally: Tally, op: string, want: string, refused: boolean, verdict: Verdict): void {
  let counts = tally.get(op);
  if (counts === undefined) {
    counts = { agree: 0, differ: 0, slow: 0, refused: new Map(), cases: [] };
    tally.set(op, counts);
  }
  if (refused) {
    const word = head(pySplit(want)[0] ?? "", 16);
    counts.refused.set(word, (counts.refused.get(word) ?? 0) + 1);
  } else if (verdict === null) counts.agree++;
  else if (slow(verdict)) counts.slow++;
  else counts.differ++;
}

/** Python's ordering of strings: by code point, where JavaScript's `<` compares UTF-16 units. */
export function byCodePoint(a: string, b: string): number {
  const x = Array.from(a, (c) => c.codePointAt(0) as number);
  const y = Array.from(b, (c) => c.codePointAt(0) as number);
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return (x[i] as number) - (y[i] as number);
  return x.length - y.length;
}

/** `--tally`'s lines: each operation's counts, and what Julia said where the driver refused. */
export function showTally(tally: Tally): string[] {
  return [...tally.keys()].sort(byCodePoint).map((op) => {
    const c = tally.get(op) as Counts;
    const refused = [...c.refused.values()].reduce((a, b) => a + b, 0);
    const total = c.agree + c.differ + c.slow + refused;
    const julia = [...c.refused.entries()]
      .sort(([w1, k1], [w2, k2]) => k2 - k1 || byCodePoint(w1, w2))
      .map(([w, k]) => `${w} ${k}`)
      .join(", ");
    return (
      `  ${op} ${total}: ${c.agree} agree, ${c.differ} differ` +
      (c.slow ? `, ${c.slow} too slow` : "") +
      `, ${refused} refused` +
      (julia ? ` (Julia: ${julia})` : "")
    );
  });
}

/** `--refusals`' lines: each refused case whose Julia answer starts with `word` (`all` for any), decoded where its operation has a decoder. */
export function showRefusals(tally: Tally, word: string): string[] {
  const out: string[] = [];
  for (const op of [...tally.keys()].sort(byCodePoint)) {
    for (const [want, line] of tally.get(op)?.cases ?? []) {
      const first = pySplit(want)[0] ?? "";
      if (word !== "all" && first !== word) continue;
      const decode = DECODERS[op];
      out.push(`  ${op} (Julia: ${head(want, 40)}): ` + (decode ? decode(line) : line));
    }
  }
  return out;
}

// ---- Decoders, for `--refusals`: a case's operands as the oracle reads them, in Julia's syntax without
// its normalization, so a refusal's shape shows (#1788).

/** `types.jl`'s leaves and bound codes, by the same numbers. */
export const OPEN_LEAVES = ["Int64", "Int8", "Float64", "Bool", "Nothing", "Real", "Integer", "Signed", "Any", "Union{}",
  "Number", "DataType", "Union", "UnionAll", "Core.TypeEq", "Core.TypeofBottom"];
export const OPEN_BOUNDS: Record<number, string> = {
  1: "<:Integer", 2: ">:Integer", 3: "==Int64", 4: "<:Union{Int64, Float64}", 5: "<:Union{DataType, UnionAll}",
  6: "<:Union{Int64, Bool, Float64}",
};

/** The first operand's bytes as `types.jl`'s `prog_bytes` reads its hex: an odd count read as if led by 0. */
export function oracleBytes(line: string): number[] {
  const h = line.split(" ")[1] ?? "";
  const even = h.length % 2 ? `0${h}` : h;
  if (!/^(?:[0-9a-fA-F]{2})*$/.test(even)) throw new Error(`non-hexadecimal number found in fromhex() arg: ${even}`);
  return [...Buffer.from(even, "hex")];
}

/** `types.jl`'s `open_body`, writing what it builds: `names` for the run's binders; null where the oracle reads no type. */
export function showOpenBody(bs: number[], names: string[]): string | null {
  const os: string[] = [];
  const inner: [string, string][] = [];
  for (const b of bs) {
    const kind = Math.floor(b / 16);
    const m = b % 16;
    if (b < 16) os.push(OPEN_LEAVES[b] ?? "");
    else if (b === 66) os.push("UnitRange{Int64}");
    else if (80 <= b && b < 80 + names.length) os.push(names[b - 80] ?? "");
    else if (112 <= b && b <= 118) inner.push([`U${inner.length + 1}`, OPEN_BOUNDS[b - 112] ?? ""]);
    else if (b === 79) {
      if (inner.length) os.push(inner[inner.length - 1]?.[0] ?? "");
    } else if (b === 127) {
      if (inner.length && os.length) {
        const [v, bound] = inner.pop() ?? ["", ""];
        os.push(`(${os.pop()} where ${v}${bound})`);
      }
    } else if (b === 96 || b === 64) {
      if (!os.length) return null;
      os.push(b === 96 ? `AbstractVector{${os.pop()}}` : `Type{${os.pop()}}`);
    } else if (kind === 1 && 2 <= m && m <= 4) {
      if (os.length >= m) os.push(`Union{${os.splice(os.length - m, m).join(", ")}}`);
    } else if (kind === 2 && m <= 4) {
      if (os.length >= m) os.push(`Tuple{${os.splice(os.length - m, m).join(", ")}}`);
    } else if (kind === 3 && m <= 3) {
      if (os.length >= m + 1) {
        const xs = os.splice(os.length - m - 1, m + 1);
        os.push(`Tuple{${[...xs.slice(0, m), `Vararg{${xs[m]}}`].join(", ")}}`);
      }
    }
  }
  return !os.length || inner.length ? null : (os[os.length - 1] ?? null);
}

/** `types.jl`'s `open_side`: a count of binders (`lo` to 2), their bound codes, and a body. */
export function showOpenSide(bs: number[], lo: number): string | null {
  const n = bs[0];
  if (n === undefined || !(lo <= n && n <= 2) || bs.length < 1 + n) return null;
  const names = Array.from({ length: n }, (_, k) => `T${k + 1}`);
  const body = showOpenBody(bs.slice(1 + n), names);
  if (body === null) return null;
  let wheres = "";
  for (let k = n - 1; k >= 0; k--) wheres += ` where ${names[k]}${OPEN_BOUNDS[bs[1 + k] ?? -1] ?? ""}`;
  return body + wheres;
}

/** A `subopen`, `subinner` or `subarm` case: `left <: right`, as `types.jl`'s `subopen_of` reads it. */
export function showSubopen(line: string): string {
  const bs = oracleBytes(line);
  const sep = bs.indexOf(0xff);
  if (sep < 0) return "error: no 255 between the sides";
  const a = showOpenSide(bs.slice(0, sep), 1);
  const b = showOpenSide(bs.slice(sep + 1), 0);
  return `${a || "error"}  <:  ${b || "error"}`;
}

export const DECODERS: Record<string, (line: string) => string> = { subopen: showSubopen, subinner: showSubopen, subarm: showSubopen };

// ---- Shrinking on the stream

/** Python's ordering of `(len(s), s)`: shorter first, then by the first choice that differs. */
export function streamOrder(a: bigint[], b: bigint[]): number {
  if (a.length !== b.length) return a.length - b.length;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] as bigint;
    const y = b[i] as bigint;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/** Whether stream `a` is simpler than `b`: shorter, or as long and smaller where they first differ. */
export const simpler = (a: bigint[], b: bigint[]) => streamOrder(a, b) < 0;

/** Streams a little simpler than `stream`: runs of choices deleted, and single choices made smaller, with or without the choices after them. */
export function candidates(stream: bigint[]): bigint[][] {
  const out: bigint[][] = [];
  for (const run of [8, 4, 2, 1]) {
    for (let at = 0; at < stream.length - run + 1; at++) out.push([...stream.slice(0, at), ...stream.slice(at + run)]);
  }
  stream.forEach((v, at) => {
    for (const smaller of [0n, 1n, v >> 32n, v >> 8n, v >> 1n, v - 1n, v & (v - 1n)]) {
      if (0n <= smaller && smaller < v) {
        // A smaller choice often makes the next ones mean something else, so also try it with them deleted.
        for (const drop of [0, 1, 2]) out.push([...stream.slice(0, at), smaller, ...stream.slice(at + 1 + drop)]);
      }
    }
  });
  const seen = new Set<string>();
  return out.filter((s) => {
    const key = s.join(",");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * The simplest failing stream that greedy steps reach from `stream`. `make` turns streams into cases with
 * the streams they really used, and `fails` says which of a list of cases fail. Each round tries every
 * candidate in one batch, so a round is one run of the driver and one of the oracle.
 */
export async function shrink<C extends { stream: bigint[] }>(
  make: (streams: bigint[][]) => Promise<C[]>,
  fails: (cases: C[]) => Promise<boolean[]>,
  stream: bigint[],
  rounds = 200,
): Promise<bigint[]> {
  for (let r = 0; r < rounds; r++) {
    const tried = await make(candidates(stream));
    const bad = await fails(tried);
    const better = tried.filter((c, i) => bad[i] && simpler(c.stream, stream)).map((c) => c.stream);
    if (!better.length) break;
    stream = better.reduce((best, s) => (streamOrder(s, best) < 0 ? s : best));
  }
  return stream;
}

// ---- The command

/** A message to standard error, and the run ends with status 1 (Python's `sys.exit(message)`). */
function fail(message: string): never {
  writeErr(`${message}\n`);
  process.exit(1);
}

const USAGE =
  "usage: difftest.ts [-h] [--fuzz FUZZ] [--seed SEED] [--only [ONLY ...]] [--replay REPLAY] [--save]\n" +
  "                   [--no-build] [--chunk CHUNK] [--timeout TIMEOUT] [--case-timeout CASE_TIMEOUT]\n" +
  "                   [--tally] [--reuse]\n" +
  "                   [--refusals WORD]\n" +
  "                   crate\n";

const OPTIONS = `options:
  -h, --help            show this help message and exit
  --fuzz FUZZ           how many cases to generate
  --seed SEED
  --only [ONLY ...]     only these operations
  --replay REPLAY       run one case from its stream of choices, in hex
  --save                keep shrunk failures as regressions
  --no-build            use the driver as it was last built
  --reuse               print the pass recorded for the same cases, driver, oracle and engine, and run nothing
  --chunk CHUNK         how many cases one driver process runs (200); a long run of quick cases wants thousands
  --timeout TIMEOUT     seconds for the driver on one chunk of cases, before they are rerun one by one
  --case-timeout CASE_TIMEOUT
                        seconds for the driver on one case, past which it is reported too slow
  --tally               count the generated cases' answers by operation, refusals by Julia's answer
  --refusals WORD       with the tally, list the refused cases where Julia's answer starts with WORD (all: any)
`;

/** The command's arguments, read as `difftest.py`'s argparse reads them. */
export interface Args {
  crate: string;
  fuzz: bigint;
  seed: bigint;
  only: string[];
  replay: string | null;
  save: boolean;
  noBuild: boolean;
  reuse: boolean;
  chunk: bigint;
  timeout: number;
  caseTimeout: number;
  tally: boolean;
  refusals: string | null;
}

class Usage extends Error {}

/** Python's `float(text)`. */
function pyFloat(text: string): number {
  const t = text.trim().toLowerCase().replace(/(?<=\d)_(?=\d)/g, "");
  if (/^[+-]?(inf|infinity)$/.test(t)) return t.startsWith("-") ? -Infinity : Infinity;
  if (/^[+-]?nan$/.test(t)) return NaN;
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/.test(t)) throw new Error("bad float");
  return Number(t);
}

export function parseArgs(argv: string[], crateNames: string[]): Args | "help" {
  const args: Args = {
    crate: "", fuzz: 1000n, seed: 1n, only: [], replay: null, save: false, noBuild: false, reuse: false,
    chunk: BigInt(limits.chunk), timeout: limits.chunkPatience, caseTimeout: limits.casePatience, tally: false, refusals: null,
  };
  const flags = ["--help", "--fuzz", "--seed", "--only", "--replay", "--save", "--no-build", "--reuse", "--chunk", "--timeout", "--case-timeout", "--tally", "--refusals"];
  const takesValue = new Set(["--fuzz", "--seed", "--replay", "--chunk", "--timeout", "--case-timeout", "--refusals"]);
  const positional: string[] = [];
  const isFlag = (w: string) => w.startsWith("-") && w.length > 1 && !/^-\d/.test(w);
  for (let i = 0; i < argv.length; i++) {
    const word = argv[i] as string;
    if (word === "--") {
      positional.push(...argv.slice(i + 1));
      break;
    }
    if (!isFlag(word)) {
      positional.push(word);
      continue;
    }
    if (word === "-h") return "help";
    const [name, inline] = word.includes("=") ? [word.slice(0, word.indexOf("=")), word.slice(word.indexOf("=") + 1)] : [word, null];
    const matches = flags.filter((f) => f === name || f.startsWith(name));
    const flag = matches.includes(name) ? name : matches.length === 1 ? matches[0] : null;
    if (flag === null || flag === undefined) {
      if (matches.length > 1) throw new Usage(`ambiguous option: ${name} could match ${matches.join(", ")}`);
      throw new Usage(`unrecognized arguments: ${word}`);
    }
    if (flag === "--help") return "help";
    if (flag === "--only") {
      args.only = [];
      if (inline !== null) args.only.push(inline);
      else while (i + 1 < argv.length && !isFlag(argv[i + 1] as string)) args.only.push(argv[++i] as string);
      continue;
    }
    if (!takesValue.has(flag)) {
      if (inline !== null) throw new Usage(`argument ${flag}: ignored explicit argument '${inline}'`);
      if (flag === "--save") args.save = true;
      if (flag === "--no-build") args.noBuild = true;
      if (flag === "--reuse") args.reuse = true;
      if (flag === "--tally") args.tally = true;
      continue;
    }
    let value = inline;
    if (value === null) {
      const next = argv[i + 1];
      if (next === undefined || isFlag(next)) throw new Usage(`argument ${flag}: expected one argument`);
      value = next;
      i++;
    }
    const bad = (type: string) => new Usage(`argument ${flag}: invalid ${type} value: '${value}'`);
    try {
      if (flag === "--fuzz") args.fuzz = pyInt(value);
      else if (flag === "--seed") args.seed = pyInt(value);
      else if (flag === "--chunk") args.chunk = pyInt(value);
      else if (flag === "--timeout") args.timeout = pyFloat(value);
      else if (flag === "--case-timeout") args.caseTimeout = pyFloat(value);
    } catch {
      throw bad(flag === "--fuzz" || flag === "--seed" || flag === "--chunk" ? "int" : "float");
    }
    if (flag === "--replay") args.replay = value;
    if (flag === "--refusals") args.refusals = value;
  }
  if (!positional.length) throw new Usage("the following arguments are required: crate");
  const crate = positional[0] as string;
  if (!crateNames.includes(crate)) {
    throw new Usage(`argument crate: invalid choice: '${crate}' (choose from ${crateNames.map((c) => `'${c}'`).join(", ")})`);
  }
  if (positional.length > 1) throw new Usage(`unrecognized arguments: ${positional.slice(1).join(" ")}`);
  args.crate = crate;
  return args;
}

/**
 * The regressions of a crate: each line's operation and operands, written as the driver reads them. An
 * operation in `names` may write its first operand `:name`, resolved to its index in that list (#3113);
 * a name the list lacks is an error.
 */
export function readRegressions(text: string, names: Record<string, () => string[]> = {}): Case[] {
  const out: Case[] = [];
  for (const row of splitLines(text)) {
    const words = pySplit(row.split("#")[0] ?? "");
    if (!words.length) continue;
    const op = words[0] as string;
    const operand = (w: string, i: number) => {
      if (i > 0 || !w.startsWith(":")) return hex(pyInt(w, 16));
      const list = names[op]?.();
      if (list === undefined) throw new Error(`regression \`${row.trim()}\`: ${op} takes no names`);
      const at = list.indexOf(w.slice(1));
      if (at < 0) throw new Error(`regression \`${row.trim()}\`: ${op} has no ${w}`);
      return hex(BigInt(at));
    };
    out.push({ line: [op, ...words.slice(1).map(operand)].join(" "), stream: [] });
  }
  return out;
}

/** A case's line as a regression keeps it: its first operand by name, for an operation in `names` (#3113). */
export function namedLine(line: string, names: Record<string, () => string[]> = {}): string {
  const words = line.split(" ");
  const list = names[words[0] as string]?.();
  const name = list === undefined || words.length < 2 ? undefined : list[Number(pyInt(words[1] as string, 16))];
  return name === undefined ? line : [words[0], `:${name}`, ...words.slice(2)].join(" ");
}

const print = (text: string) => writeOut(`${text}\n`);

export async function main(argv: string[]): Promise<number> {
  const table = crates();
  // Every crate with a difftest, a line each, for presubmit (#1971): some crates' generators are
  // Python's and some TypeScript's, so neither side's list is the whole.
  if (argv.length === 1 && argv[0] === "--crates") {
    print(Object.keys(table).sort(byCodePoint).join("\n"));
    return 0;
  }
  let parsed: Args | "help";
  try {
    parsed = parseArgs(argv, Object.keys(table).sort(byCodePoint));
  } catch (e) {
    if (!(e instanceof Usage)) throw e;
    writeErr(`${USAGE}difftest.ts: error: ${e.message}\n`);
    return 2;
  }
  if (parsed === "help") {
    const doc = readFileSync(import.meta.path, "utf8");
    const text = (/\/\*\*\n([\s\S]*?)\n \*\//.exec(doc)?.[1] ?? "").replace(/^ \*( |$)/gm, "");
    writeOut(`${USAGE}\n${text}\n\npositional arguments:\n  crate\n\n${OPTIONS}`);
    return 0;
  }
  const args = parsed;
  limits.chunk = Math.max(1, Number(args.chunk));
  limits.chunkPatience = args.timeout;
  limits.casePatience = args.caseTimeout;
  const spec = table[args.crate] as Crate;
  const binary = join(ROOT, spec.binary);

  if (!args.noBuild) {
    const built = Bun.spawnSync(["bazel", "build", spec.driver], { cwd: ROOT });
    if (built.exitCode !== 0) fail(`error: building ${spec.driver} failed:\n${tail(pyText(built.stderr), 3000)}`);
  }

  const gens = new Generators(args.crate, args.only);
  try {
    // Shrinking a difference keeps to differences: a candidate that is merely slow isn't one.
    const fails = async (cases: Case[]) => (await compare(args.crate, binary, cases)).map((v) => v !== null && !slow(v));

    if (args.replay !== null) {
      const [one] = await gens.make([pySplit(args.replay).join(" ")]);
      const c = one as Case;
      const [verdict] = await compare(args.crate, binary, [c]);
      print(`  ${c.line}\n    stream: ${showStream(c.stream)}`);
      if (verdict) {
        print(`    driver: ${verdict[0]}\n    julia:  ${verdict[1]}`);
        return 1;
      }
      print("    agree");
      return 0;
    }

    const regressions = join(ROOT, `tests/difftest/${args.crate}/regressions.txt`);
    const old = existsSync(regressions) ? readRegressions(readFileSync(regressions, "utf8"), spec.names) : [];
    const fresh = await gens.fuzz(args.fuzz, args.seed);

    // A pass on the same inputs is reported, not run again (#2253). Not with --save, --tally or
    // --refusals, which are asked for what a run prints or keeps.
    const reusing = args.reuse && !args.save && !args.tally && args.refusals === null;
    const key = reusing ? reuseKey(args.crate, spec, old.map((c) => c.line), fresh.map((c) => c.line), args.caseTimeout) : null;
    if (key !== null) {
      const pass = lookup(`difftest-${args.crate}`, key);
      if (pass !== null) {
        print(`${pass.summary} (reused: the same cases, driver, oracle and engine passed at ${pass.commit.slice(0, 8)})`);
        return 0;
      }
      const parts = changed(`difftest-${args.crate}`, key);
      if (parts !== null) writeErr(`${args.crate}: no pass to reuse; changed since the last one: ${parts.join(", ")}\n`);
    }

    const verdictsOld = await compare(args.crate, binary, old);
    if (args.tally || args.refusals) counted.tally = new Map();
    const verdictsNew = await compare(args.crate, binary, fresh);
    const tally = counted.tally;
    counted.tally = null;
    const slowCases: [Case, boolean][] = [
      ...old.filter((_, i) => slow(verdictsOld[i] ?? null)).map((c): [Case, boolean] => [c, false]),
      ...fresh.filter((_, i) => slow(verdictsNew[i] ?? null)).map((c): [Case, boolean] => [c, true]),
    ];
    const badOld = old.flatMap((c, i) => {
      const v = verdictsOld[i] ?? null;
      return v && !slow(v) ? [[c, v] as const] : [];
    });
    const badNew = fresh.filter((_, i) => {
      const v = verdictsNew[i] ?? null;
      return v !== null && !slow(v);
    });
    const total = old.length + fresh.length;
    const summary =
      `${args.crate}: ${old.length} regressions and ${fresh.length} generated cases (seed ${args.seed}): ` +
        `${total - badOld.length - badNew.length - slowCases.length} agree, ${badOld.length + badNew.length} differ` +
        (slowCases.length ? `, ${slowCases.length} too slow (over ${formatG(args.caseTimeout)} s)` : "") +
        (counted.refused ? ` (${counted.refused} of those agreeing refused)` : "") +
        showParts(counted.parts);
    print(summary);
    if (key !== null && badOld.length + badNew.length + slowCases.length === 0) record(`difftest-${args.crate}`, key, headCommit(), summary);
    if (tally !== null) {
      print("tally of the generated cases, by operation:");
      print(showTally(tally).join("\n"));
      if (args.refusals) {
        print(`refused cases, Julia: ${args.refusals}:`);
        print(showRefusals(tally, args.refusals).join("\n"));
      }
    }
    const save = (text: string) => {
      mkdirSync(dirname(regressions), { recursive: true });
      appendFileSync(regressions, text);
    };
    // A slow case is reported as it is: shrinking it would run many more slow candidates (#622).
    for (const [c, generated] of slowCases.slice(0, 5)) {
      const withStream = generated && c.stream.length > 0;
      print(`  too slow: ${c.line}` + (withStream ? `\n    stream: ${showStream(c.stream)}` : ""));
      if (args.save && withStream) save(`${namedLine(c.line, spec.names)}  # seed ${args.seed}, too slow\n`);
    }
    for (const [c, [g, w]] of badOld.slice(0, 5)) print(`  regression ${c.line}\n    driver: ${g}\n    julia:  ${w}`);
    const seen = new Set<string>();
    for (const c of badNew.slice(0, 5)) {
      const small = await shrink((streams) => gens.make(streams), fails, c.stream);
      const [made] = await gens.make([small]);
      const m = made as Case;
      if (seen.has(m.line)) continue;
      seen.add(m.line);
      const [verdict] = await compare(args.crate, binary, [m]);
      if (!verdict) throw new TypeError("cannot unpack non-iterable NoneType object");
      print(`  ${m.line}\n    stream: ${showStream(m.stream)}\n    driver: ${verdict[0]}\n    julia:  ${verdict[1]}`);
      if (args.save) save(`${namedLine(m.line, spec.names)}  # seed ${args.seed}\n`);
    }
    return badOld.length || badNew.length || slowCases.length ? 1 : 0;
  } finally {
    gens.close();
    closeServers();
  }
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
