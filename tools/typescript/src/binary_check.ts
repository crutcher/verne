/**
 * Runs the built `verne` binary on the conformance programs, as `verne FILE`, and checks what it writes
 * against Julia's (#313; ported from `tools/python/binary_check.py`, #829, #1890).
 *
 *     bun tools/typescript/src/binary_check.ts        after `bazel build //crates/verne/cli/verne`
 *
 * `cli::session` is proved to give the effects of a run; the binary's `main` only performs them. This
 * checks that the binary, through the OS, writes what Julia does:
 * - `tests/conformance/syntax_errors`: its whole stderr is the `.err` file, and it exits 1;
 * - `tests/conformance/reports` (#642): likewise, the `.err` file being Julia's stderr less its stack
 *   trace;
 * - `tests/conformance/run`: its stdout is the `.out` file's output, its stderr starts with the `.out`
 *   file's warnings, then `ERROR: LoadError: ` and the status line when that isn't `ok`, and it exits 0
 *   only for `ok`.
 * Each program is compared by its `# compare:` modes, or its folder's (`compare.ts`, #1535), as
 * `tests/conformance/regenerate.sh` wrote the expectation: the binary's output is normalised by the same
 * library, except for `paths`, which this checks more strictly by putting the path into the expectation
 * (`named`). Output that differs from the expectation byte for byte is then held to it by the library's
 * `agree` (#1634): by the float relation for a `float` program, and with the program's entries in
 * `tests/conformance/profile_differences.txt` applied. A `merged` program with a `.merged` file is also
 * run with both streams in one pipe, which must give that file up to its first `ERROR: `: the streams'
 * writes are in Julia's order (#957). Programs in `run/known_differences.txt` and
 * `reports/known_differences.txt` are skipped, as the conformance test expects them to differ.
 * - `tests/conformance/broken_pipe` (#3372): each runs with stdout a pipe whose reader has closed, made as
 *   `regenerate.sh` makes it, so that every write to it fails; its whole stderr is the `.err` file, and it
 *   exits 1: the binary heeds its binding's replies, so a failed write throws rc2's `IOError` (#3370).
 * - `tests/conformance/multi` (#2355): each folder is a program of several files, run as `verne main.jl`
 *   from a copy of the folder. Its stdout and stderr, with the copy's path written `DIR`, are `main.out`
 *   and `main.err`, by main.jl's modes, and it exits 0 only when stderr has no `ERROR: `.
 *
 * Every check runs twice (#1566): as `verne FILE`, by the default evaluator (the machine, #2847), and as
 * `verne --recursion FILE`, by the recursion. `verne --help` must write the usage to stdout and exit 0.
 * Programs that never end (`ENDLESS`, #921) must write what they print while they run, and one that prints
 * for ever must keep its memory: by both evaluators, as each tells an event to the binding as it is made.
 *
 * Every run gets the caller's environment less `VERNE_DEV`, so that what is checked is the default output.
 * The development mode (`VERNE_DEV=1`, #2879) is checked on its own, on the programs of `reports` and
 * `unsupported`: the same stdout and status, and stderr the default's followed only by `verne dev: ` lines
 * (`devProblems`), a refusal's code with its registry row.
 *
 * Output is handled as bytes in `latin1` strings (one character a byte), as compare.ts does, and
 * compare.ts's functions are called directly, not through its command line.
 */
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { constants, tmpdir } from "node:os";
import { join, relative } from "node:path";
import { cratePath } from "../lib/crate_dirs.ts";
import { pyBytesRepr } from "../lib/pyrepr.ts";
import { byCodePoint, Exit, pyStrip, ROOT, splitLines } from "../lib/toolkit.ts";
import { requireFresh } from "../lib/stored_fresh.ts";
import { agree, BadModes, type Mode, modesOf, normalize, profileDifferences, shown } from "./compare.ts";

const BINARY = join(ROOT, "bazel-bin", cratePath("cli"), "verne", "verne");
const RUN = join(ROOT, "tests", "conformance", "run");
const SYNTAX = join(ROOT, "tests", "conformance", "syntax_errors");
const REPORTS = join(ROOT, "tests", "conformance", "reports");
const MULTI = join(ROOT, "tests", "conformance", "multi");
const BROKEN_PIPE = join(ROOT, "tests", "conformance", "broken_pipe");
const UNSUPPORTED = join(ROOT, "tests", "conformance", "unsupported");

/** The passes: the options before FILE, and the name a failure is reported under (#1566). */
export const PASSES: [string[], string][] = [
  [[], ""],
  [["--recursion"], " [--recursion]"],
];

/** Bytes, as a `latin1` string. */
const latin1 = (b: Buffer | Uint8Array) => Buffer.from(b).toString("latin1");
/** Text's UTF-8 bytes, as a `latin1` string. */
const utf8 = (s: string) => Buffer.from(s, "utf8").toString("latin1");

/** A process's status as Python's `returncode` gives it: the negated signal number if a signal ended it. */
function status(run: { status: number | null; signal: NodeJS.Signals | null }): number {
  if (run.status !== null) return run.status;
  return -((run.signal && constants.signals[run.signal]) || 0);
}

/**
 * The environment of a run: the caller's with `HOME` as given (unchanged when it is `undefined`), less
 * `VERNE_DEV`, or with `VERNE_DEV=1` when `dev` (#2879).
 */
function envFor(home: string | undefined, dev = false): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  if (home !== undefined) env.HOME = home;
  delete env.VERNE_DEV;
  if (dev) env.VERNE_DEV = "1";
  return env;
}

/** A run of the binary: its stdout, stderr (as `latin1` strings) and status. */
type Ran = { out: string; err: string; code: number };

/**
 * `verne FLAGS FILE` on a copy of `source` named FILE, with the path given as `given` and `HOME` as
 * `home`. An empty `HOME` is no home directory, for Julia too.
 */
function run(source: string, work: string, given = "FILE", home = "", flags: string[] = [], dev = false): Ran {
  writeFileSync(join(work, "FILE"), readFileSync(source));
  const done = spawnSync(BINARY, [...flags, given], { cwd: work, env: envFor(home, dev), stdio: ["inherit", "pipe", "pipe"], maxBuffer: 1 << 30 });
  if (done.error !== undefined) throw done.error;
  return { out: latin1(done.stdout), err: latin1(done.stderr), code: status(done) };
}

/**
 * `verne FLAGS FILE` on a copy of `source`, its stdout a pipe whose reader has closed (#3372): a FIFO
 * opened both ways, then for writing, then closed for reading, as `regenerate.sh` makes it, so it has no
 * reader before the binary starts. Its stderr and status.
 */
function runBroken(source: string, work: string, flags: string[] = []): Ran {
  writeFileSync(join(work, "FILE"), readFileSync(source));
  const fifo = join(work, "fifo");
  rmSync(fifo, { force: true });
  const script = 'fifo=$1; shift; mkfifo "$fifo" && exec 3<> "$fifo" 4> "$fifo" 3<&- && rm -f "$fifo" && exec "$@" >&4 4>&-';
  const done = spawnSync("sh", ["-c", script, "sh", fifo, BINARY, ...flags, "FILE"], { cwd: work, env: envFor(""), stdio: ["inherit", "ignore", "pipe"], maxBuffer: 1 << 30 });
  if (done.error !== undefined) throw done.error;
  return { out: "", err: latin1(done.stderr), code: status(done) };
}

/** What `verne FLAGS FILE` writes with stdout and stderr in one pipe, cut by the `merged` mode. */
function runMerged(source: string, work: string, flags: string[] = []): string {
  writeFileSync(join(work, "FILE"), readFileSync(source));
  // Both streams into one pipe, as Python's stderr=STDOUT gives them.
  const done = spawnSync("sh", ["-c", 'exec "$@" 2>&1', "sh", BINARY, ...flags, "FILE"], {
    cwd: work,
    env: envFor(""),
    stdio: ["inherit", "pipe", "inherit"],
    maxBuffer: 1 << 30,
  });
  if (done.error !== undefined) throw done.error;
  return normal(source, latin1(done.stdout), work, true);
}

/** The modes that change output here: `paths` is checked through `named`, and `exact` changes nothing. */
const NORMALISING: Mode[] = ["frames", "worlds", "gensyms", "addresses"];
const MODES = new Map<string, Mode[]>();

/** compare.ts's message for bad modes, as its command line wrote it, ending the run. */
function library<T>(f: () => T): T {
  try {
    return f();
  } catch (e) {
    if (e instanceof BadModes) throw new Exit(`error: ${e.message}`);
    throw e;
  }
}

/** Each program's modes. */
function readModes(sources: string[]): void {
  library(() => {
    for (const s of sources) MODES.set(s, modesOf(s));
  });
}

const modes = (source: string) => MODES.get(source) ?? [];

/** The FILE the binary ran, its path resolved. */
const fileIn = (work: string) => join(realpathSync(work), "FILE");

/**
 * The binary's output normalised by the program's modes, as regenerate.sh normalised Julia's (all but
 * `paths`); `merged`: the output is both streams in one pipe.
 */
function normal(source: string, output: string, work: string, merged = false): string {
  if (!merged && !modes(source).some((m) => NORMALISING.includes(m))) return output;
  return library(() => {
    let ms = modes(source);
    if (merged && !ms.includes("merged")) throw new BadModes(`${source} isn't \`merged\` (its modes are ${ms.join(" ")})`);
    if (!merged) ms = ms.filter((m) => m !== "merged");
    ms = ms.filter((m) => m !== "paths");
    return normalize(output, ms, { path: fileIn(work), home: process.env.HOME ?? "" });
  });
}

let entries: ReturnType<typeof profileDifferences> | null = null;

/**
 * Whether output `got` agrees with the expectation `want`: byte for byte, or else by the library's
 * `agree`, which applies the program's profile differences and, for a `float` program, the float
 * relation (#1634).
 */
function same(source: string, got: string, want: string): boolean {
  if (got === want) return true;
  entries ??= profileDifferences();
  const all = entries;
  return agree(want, got, modes(source), shown(source), all) === null;
}

const count = (s: string, sub: string) => s.split(sub).length - 1;

/** Whether output `got` starts with the lines `want` (each ending in a newline), as `same` says. */
function startsLike(source: string, got: string, want: string): boolean {
  if (got.startsWith(want)) return true;
  const n = count(want, "\n");
  const head = count(got, "\n") >= n ? got
        .split("\n")
        .slice(0, n)
        .map((l) => `${l}\n`)
        .join("") : got;
  return same(source, head, want);
}

/**
 * Programs that never end (#921), each with the options it is checked under: a print, then a loop; and a
 * loop that prints, which writes inside a statement that never ends. Both by either evaluator: each tells
 * its binding an event as it is made (lower's `advance_told`, #3370 item 4).
 */
export const ENDLESS: [string, string, number, string[][]][] = [
  ["a loop after a print", "println(1); while true end\n", 1, [[], ["--recursion"]]],
  ["a loop that prints", "i = 0\nwhile true\n  global i = i + 1\n  println(i)\nend\n", 40000, [[], ["--recursion"]]],
];

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * The first `lines` lines `verne FLAGS FILE` writes, as Python's `readline` gives them (an empty one for
 * each past the end), then whether it is still running 0.2 s later and its peak memory then (`VmHWM`, kB),
 * if it is. A run is killed after 60 s, and when this is done.
 */
async function firstLines(work: string, flags: string[], lines: number): Promise<[string[], boolean, number | null]> {
  const child = spawn(BINARY, [...flags, "FILE"], { cwd: work, env: envFor(undefined), stdio: ["inherit", "pipe", "ignore"] });
  const stop = setTimeout(() => child.kill("SIGKILL"), 60_000);
  try {
    const got: string[] = [];
    let partial = "";
    await new Promise<void>((done) => {
      const finish = () => {
        child.stdout.pause();
        child.stdout.removeAllListeners("data");
        done();
      };
      child.stdout.on("data", (chunk: Buffer) => {
        const parts = (partial + latin1(chunk)).split("\n");
        partial = parts.pop() as string;
        for (const p of parts) if (got.length < lines) got.push(`${p}\n`);
        if (got.length >= lines) finish();
      });
      child.stdout.on("end", () => {
        if (partial && got.length < lines) got.push(partial);
        partial = "";
        finish();
      });
    });
    while (got.length < lines) got.push("");
    await sleep(200); // a run that has ended is seen to have
    const running = child.exitCode === null && child.signalCode === null;
    let peak: number | null = null;
    const statusFile = `/proc/${child.pid}/status`;
    if (running && existsSync(statusFile)) {
      const m = /VmHWM:\s*(\d+)/.exec(readFileSync(statusFile, "latin1"));
      if (m) peak = Number(m[1]);
    }
    return [got, running, peak];
  } finally {
    clearTimeout(stop);
    child.kill("SIGKILL");
  }
}

/**
 * What is wrong with how verne runs programs that never end, and the number of runs: each must write its
 * first lines while it runs, and one that prints for ever must not grow (its peak, once it has written
 * 40,000 lines).
 */
export async function endless(work: string): Promise<[string[], number]> {
  const bad: string[] = [];
  let runs = 0;
  for (const [name, text, lines, ways] of ENDLESS) {
    for (const flags of ways) {
      runs += 1;
      writeFileSync(join(work, "FILE"), text);
      const [got, running, peak] = await firstLines(work, flags, lines);
      const how = `${name}${flags.length ? ` with ${flags.join(" ")}` : ""}`;
      if (got.some((l, i) => l !== `${i + 1}\n`) || !running) bad.push(`${how}: its output doesn't come out while it runs`);
      else if (peak !== null && peak > 64 * 1024) bad.push(`${how}: it keeps what it wrote (${peak} kB)`);
    }
  }
  return [bad, runs];
}

/** The lines that name the file with the home directory as `~` (Julia's `contractuser`, #487). */
const SHOWN = ["   @ ", utf8("└ @ ")];

/**
 * An expectation, which writes the file as FILE, with the path verne must name it by: its absolute
 * path, as Julia's `abspath` gives it (#487); and when `HOME` is the work directory, `~/FILE` on the
 * stack frame's and the warning's location lines.
 */
export function named(expected: string, work: string, atHome = false): string {
  const full = utf8(fileIn(work));
  return expected
    .split("\n")
    .map((l) => l.replaceAll("FILE", atHome && SHOWN.some((p) => l.startsWith(p)) ? "~/FILE" : full))
    .join("\n");
}

const read = (path: string) => latin1(readFileSync(path));
const withSuffix = (path: string, suffix: string) => path.replace(/\.[^./]*$/, "") + suffix;
const rel = (path: string) => relative(ROOT, path);

/** A `.out` file's status line, warning lines and output. */
export function expectedRun(outFile: string): [string, string[], string] {
  const lines = read(outFile).split("\n");
  const [status = "", ...rest] = lines;
  const warnings: string[] = [];
  while (rest.length && ((rest[0] as string).startsWith(utf8("┌ Warning")) || (rest[0] as string).startsWith(utf8("└ @ ")))) {
    warnings.push(rest.shift() as string);
  }
  return [status, warnings, rest.join("\n")];
}

/** A `merged` program's `.merged` file, if it has one, against the binary's two streams in one pipe: the number of runs, and what differs. */
function checkMerged(source: string, work: string, flags: string[] = [], tag = ""): [number, string[]] {
  const merged = withSuffix(source, ".merged");
  if (!modes(source).includes("merged") || !existsSync(merged)) return [0, []];
  if (!same(source, runMerged(source, work, flags), named(read(merged), work))) {
    return [1, [`${rel(source)}${tag}: stdout and stderr in one pipe differ in order`]];
  }
  return [1, []];
}

/** The program paths a folder's `known_differences.txt` names. */
export function knownDifferences(folder = RUN): Set<string> {
  const text = readFileSync(join(folder, "known_differences.txt"), "utf8").replace(/\r\n?/g, "\n");
  const out = new Set<string>();
  for (const l of splitLines(text)) {
    const kept = pyStrip(l.split("#")[0] ?? "");
    if (kept) out.add(kept);
  }
  return out;
}

/** The `.jl` files directly in a folder, sorted (pathlib's `sorted(folder.glob("*.jl"))`). */
function programs(folder: string): string[] {
  return readdirSync(folder)
    .filter((f) => f.endsWith(".jl"))
    .map((f) => join(folder, f))
    .sort(byCodePoint);
}

const basename = (path: string) => path.slice(path.lastIndexOf("/") + 1);

/** Each multi-file program's `main.jl` (#2355): one a folder of `multi/`, sorted. */
export function multiPrograms(folder = MULTI): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(folder, d.name, "main.jl")))
    .map((d) => join(folder, d.name, "main.jl"))
    .sort(byCodePoint);
}

/** Output with the folder `dir`'s path written `DIR`, as regenerate.sh writes a multi-file program's. */
export function inDir(output: string, dir: string): string {
  return output.split(`${utf8(dir)}/`).join("DIR/");
}

/** Every multi-file program through `verne FLAGS main.jl`, from a fresh copy of its folder in `work`; each difference goes in `bad`. How many runs it checked. */
function checkMulti(work: string, flags: string[], tag: string, bad: string[]): number {
  let checked = 0;
  for (const main of multiPrograms()) {
    const copy = join(work, "multi");
    rmSync(copy, { recursive: true, force: true });
    cpSync(join(main, ".."), copy, { recursive: true });
    const done = spawnSync(BINARY, [...flags, "main.jl"], { cwd: copy, env: { ...process.env, HOME: "" }, stdio: ["inherit", "pipe", "pipe"], maxBuffer: 1 << 30 });
    if (done.error !== undefined) throw done.error;
    const dir = realpathSync(copy);
    const out = normal(main, inDir(latin1(done.stdout), dir), work);
    const err = normal(main, inDir(latin1(done.stderr), dir), work);
    const code = status(done);
    checked += 1;
    const problems: string[] = [];
    if (!same(main, out, read(withSuffix(main, ".out")))) problems.push("stdout");
    if (!same(main, err, read(withSuffix(main, ".err")))) problems.push("stderr");
    if ((code === 0) === err.includes("ERROR: ")) problems.push(`status ${code}`);
    if (problems.length) bad.push(`${rel(join(main, ".."))}${tag}: ${problems.join(", ")} differ`);
  }
  return checked;
}

/** Every conformance program through `verne FLAGS FILE`; each difference goes in `bad`, its name ending in `tag`. How many runs it checked. */
function checkPass(work: string, flags: string[], tag: string, bad: string[]): number {
  const known = knownDifferences();
  let checked = 0;
  programs(SYNTAX).forEach((source, n) => {
    // The first program also through a path that normalizes to FILE's, and with the work directory as
    // `HOME` (#487).
    const ways: [string, boolean][] = [["FILE", false], ...(n === 0 ? ([["./sub/..//FILE", false], ["FILE", true]] as [string, boolean][]) : [])];
    for (const [given, atHome] of ways) {
      const r = run(source, work, given, atHome ? work : "", flags);
      const err = normal(source, r.err, work);
      checked += 1;
      if (!same(source, err, named(read(withSuffix(source, ".err")), work, atHome)) || r.code !== 1) {
        const how = `as ${given}` + (atHome ? ", at home" : "");
        bad.push(`${rel(source)} (${how})${tag}: stderr or status differs (status ${r.code})`);
      }
    }
  });
  for (const source of programs(BROKEN_PIPE)) {
    const r = runBroken(source, work, flags);
    const err = normal(source, r.err, work);
    checked += 1;
    if (!same(source, err, named(read(withSuffix(source, ".err")), work)) || r.code !== 1) {
      bad.push(`${rel(source)}${tag}: with stdout a broken pipe, stderr or status differs (status ${r.code})`);
    }
  }
  const knownReports = knownDifferences(REPORTS);
  for (const source of programs(REPORTS)) {
    const r0 = rel(source);
    if (knownReports.has(r0)) continue;
    const r = run(source, work, "FILE", "", flags);
    const err = normal(source, r.err, work);
    checked += 1;
    if (!same(source, err, named(read(withSuffix(source, ".err")), work)) || r.code !== 1) {
      bad.push(`${r0}${tag}: stderr or status differs (status ${r.code})`);
    }
    const [runs, wrong] = checkMerged(source, work, flags, tag);
    checked += runs;
    bad.push(...wrong);
  }
  for (const source of programs(RUN)) {
    const r0 = rel(source);
    if (known.has(r0) || known.has(basename(source))) continue;
    const [st, warnings, output] = expectedRun(withSuffix(source, ".out"));
    // A program with warnings also with the work directory as `HOME` (#487).
    for (const atHome of [false, ...(warnings.length ? [true] : [])]) {
      const r = run(source, work, "FILE", atHome ? work : "", flags);
      const out = normal(source, r.out, work);
      const err = normal(source, r.err, work);
      checked += 1;
      let wantErrStart = warnings.map((w) => `${named(w, work, atHome)}\n`).join("");
      if (st !== "ok") wantErrStart += `ERROR: LoadError: ${st}\n`;
      const problems: string[] = [];
      if (!same(source, out, named(output, work, atHome))) problems.push("stdout");
      if (!startsLike(source, err, wantErrStart) || (st === "ok" && !same(source, err, wantErrStart))) problems.push("stderr");
      if ((r.code === 0) !== (st === "ok")) problems.push(`status ${r.code}`);
      if (problems.length) bad.push(`${r0}${atHome ? " (at home)" : ""}${tag}: ${problems.join(", ")} differ`);
    }
    if (!flags.length && warnings.length && !modes(source).includes("merged")) {
      bad.push(`${r0}: warns, but isn't compared \`merged\`, so the streams' order is untested`);
    } else if (!flags.length && warnings.length && !existsSync(withSuffix(source, ".merged"))) {
      bad.push(`${r0}: warns, but has no .merged file (tests/conformance/regenerate.sh writes it)`);
    }
    const [runs, wrong] = checkMerged(source, work, flags, tag);
    checked += runs;
    bad.push(...wrong);
  }
  return checked;
}

/**
 * What is wrong with a development-mode run's stderr `dev` (#2879), given the default run's `plain` and
 * whether the run failed: it must be `plain`, then nothing for a run that didn't fail, else whole lines
 * that each start `verne dev: `, the first naming the evaluator; a report with a refusal code `[RN]` must
 * gain the exception as Verne holds it, `Unsupported(N)`, and the line for `RN` with its registry row.
 */
export function devProblems(plain: string, dev: string, failed: boolean): string[] {
  if (!dev.startsWith(plain)) return ["stderr doesn't start with the default's"];
  const tail = dev.slice(plain.length);
  if (!failed) return tail ? ["a run that didn't fail wrote more"] : [];
  if (!tail.endsWith("\n")) return ["the development lines don't end in a newline"];
  const lines = tail.slice(0, -1).split("\n");
  const problems: string[] = [];
  if (lines.some((l) => !l.startsWith("verne dev: "))) problems.push("a line after the report doesn't start `verne dev: `");
  if (!/^verne dev: evaluator: (recursion|machine)$/.test(lines[0] ?? "")) problems.push("the first line doesn't name the evaluator");
  const code = /not supported by verne yet \[R(\d+)\]/.exec(plain)?.[1];
  if (code !== undefined) {
    if (!lines.includes(`verne dev: exception: Unsupported(${code})`)) problems.push(`no exception line for R${code}`);
    const line = lines.find((l) => l.startsWith(`verne dev: refusal R${code}`));
    if (line === undefined) problems.push(`no line for R${code}`);
    else if (!line.startsWith(`verne dev: refusal R${code} `) || line.includes("not in tests/refusals/registry.tsv")) problems.push(`R${code} has no registry row`);
  }
  return problems;
}

/** The development mode (#2879) on the programs of `reports` and `unsupported`, by the default evaluator; each difference goes in `bad`. How many programs it checked. */
function checkDev(work: string, bad: string[]): number {
  let checked = 0;
  for (const source of [...programs(REPORTS), ...programs(UNSUPPORTED)]) {
    const plain = run(source, work);
    const dev = run(source, work, "FILE", "", [], true);
    checked += 1;
    const problems = devProblems(plain.err, dev.err, plain.code !== 0);
    if (dev.out !== plain.out) problems.push("stdout differs");
    if (dev.code !== plain.code) problems.push(`status ${dev.code}, not ${plain.code}`);
    if (problems.length) bad.push(`${rel(source)} [VERNE_DEV=1]: ${problems.join("; ")}`);
  }
  return checked;
}

export async function main(): Promise<number> {
  try {
    if (!existsSync(BINARY)) throw new Exit(`error: no ${rel(BINARY)}: build //${cratePath("cli")}/verne first`);
    requireFresh(BINARY);
    readModes([...programs(SYNTAX), ...programs(REPORTS), ...programs(BROKEN_PIPE), ...programs(RUN), ...multiPrograms()]);
    const bad: string[] = [];
    let checked = 0;
    const work = mkdtempSync(join(tmpdir(), "binary_check-"));
    try {
      mkdirSync(join(work, "sub"));
      for (const [flags, tag] of PASSES) checked += checkPass(work, flags, tag, bad) + checkMulti(work, flags, tag, bad);
      checked += checkDev(work, bad);
      // `--help`: the usage on stdout, nothing on stderr, status 0 (#1566).
      const done = spawnSync(BINARY, ["--help"], { cwd: work, stdio: ["inherit", "pipe", "pipe"], maxBuffer: 1 << 30 });
      if (done.error !== undefined) throw done.error;
      checked += 1;
      const code = status(done);
      if (!latin1(done.stdout).startsWith("usage: verne ") || done.stderr.length || code !== 0) {
        bad.push(`verne --help: wrote ${pyBytesRepr(done.stdout.subarray(0, 40))}, ${pyBytesRepr(done.stderr.subarray(0, 40))}, status ${code}`);
      }
      const [wrong, runs] = await endless(work);
      checked += runs;
      bad.push(...wrong);
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
    for (const b of bad) console.error(`error: ${b}`);
    const passes = PASSES.map(([f]) => f.join(" ") || "no option").join(", ");
    console.log(`${checked} runs through the binary (${PASSES.length} passes: ${passes}), ${bad.length} differ`);
    return bad.length ? 1 : 0;
  } catch (e) {
    if (e instanceof Exit) {
      console.error(e.message);
      return e.status;
    }
    throw e;
  }
}

if (import.meta.main) process.exit(await main());
