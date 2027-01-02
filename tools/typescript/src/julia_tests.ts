#!/usr/bin/env bun
/**
 * Julia's own tests as a conformance corpus (#2551), long before Verne can run `Test`: each `@test ex`
 * of a test file becomes a small program that prints `repr(ex)` after the setup it needs, each
 * `@test_throws T ex` one that ends with `ex`'s error (`lib/julia_tests.ts` says how the setup is
 * picked). What a program should give is what the reference Julia gives when it runs it, never the
 * test's own claim.
 *
 *     bun tools/typescript/src/julia_tests.ts survey [--files] [PATH...]
 *                                                                  what the tests need, counted, per group (per
 *                                                                  file, --files); by default every file of
 *                                                                  test/ and stdlib/NAME/test that holds a test
 *     bun tools/typescript/src/julia_tests.ts run [PATH...]        extract, run on Julia and on Verne, and tally
 *                                                                  agree / differ / refused; by default the
 *                                                                  files of tests/conformance/julia_tests/files.txt;
 *                                                                  fails for a program that differs and isn't a
 *                                                                  known difference (#3117)
 *     bun tools/typescript/src/julia_tests.ts run --update [PATH...]
 *                                                                  the same, then adds each program that agrees
 *                                                                  to the expected-pass set (passing.txt)
 *     bun tools/typescript/src/julia_tests.ts run --report OUT [PATH...]
 *                                                                  the same, with the report (and its
 *                                                                  .meta.json) written to OUT, not report.tsv
 *     bun tools/typescript/src/julia_tests.ts join [--report OUT] ROWS...
 *                                                                  the report, and the verdict of `run`, from the
 *                                                                  rows of a count's parts
 *     bun tools/typescript/src/julia_tests.ts extract --out DIR [--at REV] [PATH...]
 *                                                                  the programs only, written to DIR with an
 *                                                                  index.tsv, nothing run; --at REV: by the
 *                                                                  tool as it was at REV
 *     bun tools/typescript/src/julia_tests.ts diff BEFORE AFTER [--ids] [--common] [--top N]
 *                                                                  two extracts (directories) by program, or
 *                                                                  two reports (files) by verdict, per test
 *                                                                  file; --ids lists each change's ids,
 *                                                                  --common compares only the files both hold
 *     bun tools/typescript/src/julia_tests.ts check                every program of the expected-pass set must
 *                                                                  still be extracted the same and agree, and
 *                                                                  every known difference must still differ
 *     bun tools/typescript/src/julia_tests.ts check --prune        the same, but a known difference that now
 *                                                                  agrees or is refused leaves the list
 *     bun tools/typescript/src/julia_tests.ts check --all          the same, and every other program of every
 *                                                                  file too, as `run` does: one that now differs
 *                                                                  and isn't a known difference fails (a refusal
 *                                                                  lifted into a wrong answer, #3223); one that
 *                                                                  now agrees is only named
 *
 *     bun tools/typescript/src/julia_tests.ts rank                 the call graph of the last run's programs, their
 *                                                                  dependency order, and the blockers of the
 *                                                                  refused ones, ranked by how many programs they
 *                                                                  free and how much of the graph is downstream
 *                                                                  (build/julia_tests/rank.tsv, rank_issues.tsv,
 *                                                                  order.tsv, functions.tsv, standins.tsv)
 *
 * PATH is a file of the Julia tree, `test/int.jl`. The tree is the reference Julia's at the commit that
 * `tests/conformance/julia_tests/files.txt` pins, exported into `build/julia_tests/src/COMMIT`: from the
 * clone at `JULIA_SRC` by `git archive` when it is set (the clone's checkout is never touched); else, at
 * the commit `@julia_src` pins (MODULE.bazel, #2967), from that repository, which Bazel fetches, so no
 * Julia clone is needed (#2970); else from the clone at `~/git/julia`. Programs are written to `build/julia_tests/programs/`, and the last run's report, a row a
 * program (id, verdict, hash, detail), to `build/julia_tests/report.tsv` (`check`'s to `check.tsv`, so
 * that `rank` still reads the last `run`'s). Julia's runs are remembered
 * in the reuse store (`lib/reuse.ts`'s `storeDir()`, under `julia-tests/`), keyed by the program's
 * bytes and which Julia ran it. Which names each package of the files' `using` lines exports comes from
 * `tools/julia/julia_tests_exports.jl` (remembered under `julia-tests-exports/`), so that a program keeps
 * only the `using` lines of packages that export a name it reads; what each helper file the test files
 * `include` defines comes from the reader too, so that a program loads only the helpers whose names it
 * reads (#2924). Every Julia this tool starts runs inside a 1 GB cap (`capped`:
 * `tools/shell/probe.sh --mem 1G`), the reader 20 files at a time. Verne is the built binary: `bazel build
 * //crates/verne/cli/verne` first; `VERNE_BIN` names another (one built without its proofs, to count with).
 * `VERNE_BATCH` names a binary that runs many programs from one start (`crates/verne/cli/batch`), for a count in minutes;
 * it names no statement inside a `let` block.
 * It is refused if the process it starts from isn't the one of this tree's Base
 * (`lib/stored_process.ts`), which `//crates/verne/prelude_laws/print:prelude_print_unproved` says; `VERNE_PRELUDE_PRINT`
 * names another build of that.
 *
 * **Counting** (`run` and `check`): each result is written as it comes, to `OUT.rows` beside the report `OUT.tsv`
 * (`lib/julia_tests_rows.ts`; with the time Verne took, in ms), and the report at the end. The same command after a stop
 * goes on where the first stopped; for another binary, or after a whole count, it starts anew and keeps the older rows as
 * `OUT.rows.old`. Every 30 s a line on stderr says how far it is and how long the rest takes.
 * - `--part K/N`: only part K of N, each a fair share of every file's tests; its report is `report.K-of-N.tsv`. `join`
 *   makes the whole report of the parts' rows.
 * - `--jobs N`: programs at once (4). `--limit SECONDS`: for one run of one program (60), never for the count.
 * - `--through COMMAND`: runs `COMMAND BINARY` in place of the batch binary `BINARY`, to run it on another machine. It
 *   passes standard input and output on, and the programs' paths must hold the same files there.
 * Exit 3 says that results are missing: the rows that are there are kept.
 *
 * Each program runs on Verne twice, as `binary_check.ts` runs the conformance programs (#1566): with
 * `--recursion` and with `--machine` (the default since #2847), each named, so neither depends on the
 * default; it agrees only if both agree with Julia, and a verdict that only the machine gives says
 * `[--machine]`. Verne runs in its development mode (`VERNE_DEV=1`,
 * #2879; `lib/verne_dev.ts`), whose lines after a failed run's report name a refusal that has no code yet
 * (#2544): the report keeps `(unnamed) | at:STATEMENT` (or `exception:SHOW`), and the tally, `rank` and
 * `coverage` count it as that blocker. Where the development mode places such a refusal only in the
 * test's `let` block, the tool narrows it to the statement inside that refused, by running the program cut
 * short before each of the block's statements (`lib/julia_tests_narrow.ts`), until Verne keeps a
 * refusal's lines itself (#2899).
 *
 * The expected-pass set, `tests/conformance/julia_tests/passing.txt`, only grows: `check` fails for a
 * program in it that no longer agrees, that is no longer extracted, or that the extractor now writes
 * otherwise (its hash), and `run` names the programs outside it that agree, which `run --update` adds.
 * A program leaves the set only by hand, with the reason in the commit.
 *
 * Known differences, `tests/conformance/julia_tests/known_differences.txt` (`ID # why, #ISSUE`), are
 * programs on which Verne is known to differ from Julia, each for a filed bug. A run counts them as
 * `known`, not `differ`; `check` runs them too, and fails for one that no longer differs, which then
 * leaves the list (and `run --update` adds it to the set if it agrees). `check --prune` takes such lines
 * off itself (#2686: a layer that newly refuses a listed program otherwise costs a presubmit run).
 *
 * `rank` reads the call graph first (layer 4): `tools/julia/julia_tests_calls.jl`, in the reference Julia,
 * gives the Base, Core and stdlib functions each program calls, and those they call in turn, from Julia's
 * inference (`lib/julia_calls.ts` says what is made of it). Each file's programs are read in batches,
 * each under `tools/shell/probe.sh --mem 1G`, and remembered in the reuse store (`julia-tests-calls/`).
 * From the graph:
 * - `order.tsv`: the programs in dependency order, a program before every program whose reach holds
 *   its own. `check` reports failures in this order, so a cause comes before what it breaks;
 * - `functions.tsv`: each function, whether Verne has it, and how many programs, and refused programs,
 *   call it and reach it: which functions most programs need next;
 * - `standins.tsv`: each of eval's stand-ins (builtins_audit.tsv), with the functions Verne lacks that its
 *   whole call chain meets once it runs from Base's source, nearest first (`retirements`, #3001), which
 *   `builtins_rank.ts` reads for its `ready` tier.
 * Then each refused program gets its blockers: the refusal code Verne printed (`not supported by verne
 * yet [R3001]`, named by #2544's `tests/refusals/registry.tsv`), and, standing in until every refusal
 * has a code, the names Verne lacks (`x = (NAME)` doesn't run on the built binary) among the Base and
 * Core names the program reads and the functions it calls, those it writes bare, and the modules its
 * `using` and `import` lines load that Verne can't (`load:Random`; `load:.` for its own modules). Each blocker's row in
 * `rank.tsv` counts the programs it blocks, those it alone blocks, its step in the greedy order that frees
 * the most programs at each step, and what has it **downstream** in the graph: the refused programs and
 * the functions Verne lacks that need it, through functions Verne lacks (a function Verne has is a leaf),
 * and those it alone blocks so. `rank_issues.tsv` is the same with blockers joined into the issues that
 * lift them (the registry's, and `tests/conformance/julia_tests/blockers.tsv` for names), which the
 * feature-order review reads into the schedule's Rank. #2541's detectors are not counted yet.
 *
 *     bun tools/typescript/src/julia_tests.ts coverage [--report REPORT] [--reach REACH] [--json OUT]
 *                                                                  the last run's report per test file and per
 *                                                                  area of Julia's code it tests, for the
 *                                                                  coverage map (#2862); `--report`: another
 *                                                                  report of every file, `check --all`'s
 *
 * `coverage` reads `build/julia_tests/report.tsv` and `report.meta.json` (the Verne commit, the date and
 * the Julia of the run, which `run` writes beside it), and places each test file on the coverage map
 * (#2541) by `tests/conformance/julia_tests/areas.tsv`: `test/strings/basic.jl` tests `base/strings/`,
 * `stdlib/X/test/…` the package X. Per file and per area it counts the tests, the programs extracted,
 * each verdict, and those in the expected-pass set, with the top refusal blockers (a refusal code, or a
 * name Verne lacks, or what the development mode named: `at:STATEMENT`, a `using` or `import` as the module it
 * loads, `load:Dates`) and their issues; then the totals. `lib/julia_tests_coverage.ts` is the counting.
 * `--json OUT` writes the export that `trajectory.ts --tests` reads (`docs/design/julia-tests-coverage.json`).
 * `--reach REACH` adds `stdlib_reach.ts --json`'s rows to it, as `stdlib_reach`: how far `using PKG` gets
 * through each stdlib package (#3236, layer 3).
 * The full presubmit writes it from `check --all`'s report (`--report build/julia_tests/check.tsv`, whose
 * `check.meta.json` `check --all` writes as `run` writes its own), and the merge queue commits it onto each
 * batch it tests (`merge_queue.ts coverage`, #3236), so main's map is always main's own.
 *
 * Before and after (#2924): to measure an extractor change, `extract --out build/x/before --at HEAD`
 * (or any commit since this command came), make the change, `extract --out build/x/after`, then `diff
 * build/x/before build/x/after`: the programs added, removed and written otherwise, per file. To measure
 * the verdicts, `run --report build/x/before.tsv` and `run --report build/x/after.tsv` around a change and
 * `diff` the two: each verdict's count before and after, the moves between verdicts, and the refusal
 * blockers whose counts changed. `extract --at REV` exports the tool's directories at REV
 * (`EXPORTED_AT`) under `build/julia_tests/at/SHA/` and runs it there, sharing this tree's export of
 * Julia's and the reuse store. `lib/julia_tests_diff.ts` is the comparing.
 *
 * Exits 0; 1 for a failed check; 2 for a usage error or a missing tool; 3 for a count with results missing.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { cratePath } from "../lib/crate_dirs.ts";
import { type Downstream, downstream, emptyGraph, fnOf, type Graph, joinBatch, methodsOf, order, type Placed, retirements, uses } from "../lib/julia_calls.ts";
import { type Exports, extract, type Extracted, type FileShape, helperDefines, helperFiles, type Helpers, helperNeedsTest, NEEDS, SKIPS, type Stmt } from "../lib/julia_tests.ts";
import { type AreaRule, blockerOf, COUNTS, type Counts, coverageOf, formatCoverage, loadBlocker, loads, type Measured, parseAreas, reachOf } from "../lib/julia_tests_coverage.ts";
import { diffExtracts, diffReports, formatExtractDiff, formatIndex, formatReportDiff, type IndexRow, onCommonFiles, parseIndex, parseReport } from "../lib/julia_tests_diff.ts";
import { type CutRun, narrow } from "../lib/julia_tests_narrow.ts";
import { inPart, joinRows, openRows, parsePart, progressLine, type Row } from "../lib/julia_tests_rows.ts";
import { juliaIdentity, storeDir } from "../lib/reuse.ts";
import { preludeTexts, staleProcess } from "../lib/stored_process.ts";
import { DEV_ENV, type DevNote, devBlockerOf, devNote, refusalDetail, UNNAMED } from "../lib/verne_dev.ts";
import { requireFresh } from "../lib/stored_fresh.ts";
import { byCodePoint, Exit, juliaCommand, referenceJulia, requireReferenceJulia, ROOT } from "../lib/toolkit.ts";
import { AUDIT, parseAudit } from "./builtins_audit.ts";
import { agree, normalize } from "./compare.ts";

export { loadBlocker, loads };

export const DIR = join(ROOT, "tests", "conformance", "julia_tests");
const BUILD = join(ROOT, "build", "julia_tests");
const READER = join(ROOT, "tools", "julia", "julia_tests_read.jl");
const CALLS = join(ROOT, "tools", "julia", "julia_tests_calls.jl");
const EXPORTS = join(ROOT, "tools", "julia", "julia_tests_exports.jl");
/** Programs a Julia reads for the call graph at once: a file's 800 took 0.8 GB. */
const BATCH = 250;
/**
 * The built Verne. Found when first asked for, not when the tool loads: `extract --at REV` runs a copy of
 * the tool exported from git, where there are no crates to find.
 */
let built: string | undefined;
const verneBinary = (): string => (built ??= process.env.VERNE_BIN ?? join(ROOT, "bazel-bin", cratePath("cli"), "verne", "verne"));
/** Programs run at once, by default: four Julias are about 1 GB. */
const JOBS = 4;
/** Seconds that one run of Verne may take, by default. */
const LIMIT = 60;

/**
 * A Julia command line inside a 1 GB cap (`tools/shell/probe.sh`; every Julia process stays inside it,
 * 2026-12-26), killed after `seconds` by `timeout` inside the cap: killing `probe.sh` alone would leave
 * the Julia running. Either end is exit 137, the cap's said on stderr.
 */
export const capped = (cmd: string[], seconds: number): string[] => [
  join(ROOT, "tools", "shell", "probe.sh"),
  "--mem",
  "1G",
  "timeout",
  "-s",
  "KILL",
  `${seconds}s`,
  ...cmd,
];

/** Files the reader reads in one Julia, inside the cap. */
const READ_BATCH = 20;

/** `files.txt`: the pinned commit (`commit SHA`), then the corpus's files, one a line; `#` starts a comment. */
export function parseFiles(text: string): { commit: string; files: string[] } {
  let commit = "";
  const files: string[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.replace(/#.*/, "").trim();
    if (line === "") continue;
    const m = /^commit\s+([0-9a-f]{40})$/.exec(line);
    if (m) commit = m[1] ?? "";
    else files.push(line);
  }
  if (commit === "") throw new Exit("error: files.txt pins no commit (`commit SHA`)", 2);
  return { commit, files };
}

/** `passing.txt`: each program's id and its text's hash, a tab between, one a line; `#` lines are comments. */
export function parsePassing(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split("\n")) {
    if (line.trim() === "" || line.startsWith("#")) continue;
    const [id = "", hash = ""] = line.split("\t");
    out.set(id, hash);
  }
  return out;
}

/** `passing.txt`'s text: its header, then the set sorted by id. */
export function formatPassing(set: Map<string, string>): string {
  const head =
    "# The expected-pass set of Julia's own tests (#2551): each program must agree with the reference Julia.\n" +
    "# `bun tools/typescript/src/julia_tests.ts run --update` adds programs; one leaves only by hand. ID<TAB>HASH.\n";
  return head + [...set].sort(([a], [b]) => byCodePoint(a, b)).map(([id, h]) => `${id}\t${h}\n`).join("");
}

/**
 * `known_differences.txt`: an id a line, then `#` and why it differs, which must cite the issue filed
 * for it (`#N`); blank lines and lines that start with `#` are comments.
 */
export function parseKnown(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    const at = line.indexOf(" #");
    const id = (at < 0 ? line : line.slice(0, at)).trim();
    const why = at < 0 ? "" : line.slice(at + 2).trim();
    if (!/#\d+/.test(why)) throw new Exit(`error: known_differences.txt: ${id} cites no issue (\`ID # why, #N\`)`, 2);
    out.set(id, why);
  }
  return out;
}

/**
 * `known_differences.txt` without the lines of `ids` (#2686): `check --prune` takes off the known
 * differences that now agree or are refused, which `check` would fail on. A line that says only `as ID`
 * of a line taken off gets that line's reason, the first such; the others then say `as` the first.
 */
export function pruneKnown(text: string, ids: Set<string>): string {
  const lines = text.split("\n");
  const idOf = (line: string) => { const t = line.trim(); if (t === "" || t.startsWith("#")) return null; const at = t.indexOf(" #"); return (at < 0 ? t : t.slice(0, at)).trim(); };
  const why = new Map(lines.flatMap((l) => { const id = idOf(l); return id === null ? [] : [[id, l.slice(l.indexOf(" #") + 2).trim()] as const]; }));
  const heir = new Map<string, string>();  // a removed id → the first kept line that said `as` it
  return lines.flatMap((line) => {
    const id = idOf(line);
    if (id === null) return [line];
    if (ids.has(id)) return [];
    const as = /^as (\S+), (#\d+.*)$/.exec(why.get(id) ?? "");
    const gone = as?.[1];
    if (gone === undefined || !ids.has(gone)) return [line];
    const first = heir.get(gone);
    if (first === undefined) { heir.set(gone, id); return [`${id} # ${why.get(gone)}`]; }
    return [`${id} # as ${first}, ${as![2]}`];
  }).join("\n");
}

/** A program's hash, as `passing.txt` records it: its text's SHA-256, the first 16 digits. */
export const programHash = (program: string) => createHash("sha256").update(program).digest("hex").slice(0, 16);

/**
 * The directories of the Julia tree that are exported: the tests, and what they `include` from outside
 * them (test/operators.jl and test/abstractarray.jl load `Compiler/test/irutils.jl`).
 */
const EXPORTED = ["test", "stdlib", "Compiler/test"];

/** The commit `@julia_src` pins: the `julia-COMMIT` of its `strip_prefix` in `module` (MODULE.bazel's text), or undefined. */
export function pinnedCommit(module: string): string | undefined {
  const rule = /name = "julia_src",([^)]*)\)/.exec(module)?.[1] ?? "";
  return /strip_prefix = "julia-([0-9a-f]{40})"/.exec(rule)?.[1];
}

/**
 * Where the Julia tree at `commit` is read from (#2970): the clone at `JULIA_SRC` when it is set; else, for
 * the commit `@julia_src` pins, that repository, which Bazel fetches (MODULE.bazel, #2967), so that a
 * checkout with no Julia clone can run the tool; else the clone at `~/git/julia`.
 */
type Source = { kind: "clone"; dir: string } | { kind: "bazel"; dir: string };

function sourceOf(commit: string): Source {
  const clone = process.env.JULIA_SRC;
  if (clone !== undefined && clone !== "") return { kind: "clone", dir: clone };
  if (commit !== pinnedCommit(readFileSync(join(ROOT, "MODULE.bazel"), "utf8"))) return { kind: "clone", dir: join(homedir(), "git", "julia") };
  return { kind: "bazel", dir: pinnedSource() };
}

let pinnedDir: string | undefined;

/** `@julia_src`'s directory, fetched if it isn't yet: `bazel cquery` of its `:tests` names a file's path in it. */
function pinnedSource(): string {
  if (pinnedDir !== undefined) return pinnedDir;
  const bazel = (...args: string[]) => {
    const done = Bun.spawnSync(["bazel", ...args], { cwd: ROOT, stdout: "pipe", stderr: "pipe" });
    if (done.exitCode !== 0) throw new Exit(`error: \`bazel ${args.join(" ")}\` failed (set JULIA_SRC to read a Julia clone instead):\n${done.stderr}`, 2);
    return done.stdout.toString();
  };
  const file = bazel("cquery", "@julia_src//:tests", "--output=files").split("\n").find((l) => l.startsWith("external/")) ?? "";
  const repo = file.split("/").slice(0, 2).join("/");
  if (repo.split("/").length !== 2) throw new Exit(`error: \`bazel cquery @julia_src//:tests\` named no file of the repository`, 2);
  pinnedDir = join(bazel("info", "output_base").trim(), repo);
  return pinnedDir;
}

/** The Julia tree at `commit`, exported once (`sourceOf`); again when `EXPORTED` has changed since. */
function tree(commit: string): string {
  const at = join(BUILD, "src", commit);
  const done = join(at, ".done");
  if (existsSync(done) && readFileSync(done, "utf8") === EXPORTED.join(" ")) return at;
  const src = sourceOf(commit);
  mkdirSync(at, { recursive: true });
  // From a clone by `git archive` (its checkout is never touched); from `@julia_src`, a copy of its files.
  const command = src.kind === "clone" ? 'c=$0 r=$1 a=$2; shift 2; git -C "$c" archive "$r" "$@" | tar -x -C "$a"' : 'c=$0 r=$1 a=$2; shift 2; tar -C "$c" -c "$@" | tar -x -C "$a"';
  const archive = Bun.spawnSync(["sh", "-c", command, src.dir, commit, at, ...EXPORTED]);
  if (archive.exitCode !== 0) throw new Exit(`error: can't export ${commit} from ${src.dir} (${src.kind === "clone" ? "JULIA_SRC" : "@julia_src"}): ${archive.stderr}`, 2);
  writeFileSync(done, EXPORTED.join(" "));
  return at;
}

/** Every test file of the tree: `test/**.jl` and `stdlib/NAME/test/**.jl` that hold a `@test`. */
function allTestFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (rel: string) => {
    for (const e of readdirSync(join(root, rel), { withFileTypes: true })) {
      const p = `${rel}/${e.name}`;
      if (e.isDirectory()) walk(p);
      else if (p.endsWith(".jl") && (p.startsWith("test/") || /^stdlib\/[^/]+\/test\//.test(p)) && readFileSync(join(root, p), "utf8").includes("@test"))
        out.push(p);
    }
  };
  walk("test");
  walk("stdlib");
  return out.sort(byCodePoint);
}

/** The files' shapes, by the reader in the reference Julia. */
function shapes(root: string, files: string[]): FileShape[] {
  const out: FileShape[] = [];
  for (let i = 0; i < files.length; i += READ_BATCH) {
    const done = Bun.spawnSync(capped(juliaCommand(READER, root, ...files.slice(i, i + READ_BATCH)), 900), { cwd: ROOT, stdout: "pipe", stderr: "pipe" });
    if (done.exitCode !== 0) throw new Exit(`error: julia_tests_read.jl failed:\n${done.stderr}`, 2);
    for (const l of done.stdout.toString().split("\n")) if (l !== "") out.push(JSON.parse(l) as FileShape);
  }
  return out;
}

/** The packages the files' whole-package `using` lines name (`Random`, `Base.MathConstants`), not their own modules. */
export function packagesOf(files: FileShape[]): string[] {
  const out = new Set<string>();
  const visit = (st: Stmt): void => {
    if (st.k === "using") for (const m of st.mods ?? []) if (/^\w+(\.\w+)*$/.test(m)) out.add(m);
    for (const x of [...(st.body ?? []), ...(st.alt ?? []), ...(st.tests ?? []), ...(st.loop === undefined ? [] : [st.loop])]) visit(x);
  };
  for (const f of files) for (const st of f.body ?? []) visit(st);
  return [...out].sort(byCodePoint);
}

/**
 * The names each package exports, by `julia_tests_exports.jl` in the reference Julia, a package a Julia,
 * each inside the cap, remembered in the reuse store (`julia-tests-exports/`) by the script, the Julia and
 * the package. A package that doesn't load is left out (and remembered so): its `using` lines are kept.
 */
function exportsOf(packages: string[]): Exports {
  const cache = join(storeDir(), "julia-tests-exports");
  mkdirSync(cache, { recursive: true });
  const identity = juliaIdentity(juliaCommand());
  const script = readFileSync(EXPORTS);
  const out: Exports = new Map();
  for (const p of packages) {
    const kept = join(cache, createHash("sha256").update(identity).update("\0").update(script).update("\0").update(p).digest("hex"));
    if (!existsSync(kept)) {
      const done = Bun.spawnSync(capped(juliaCommand(EXPORTS, p), 300), { cwd: ROOT, stdout: "pipe", stderr: "pipe" });
      // Exit 3: a path that names no package (`Main.M`, `import Base.copy`), not a package that doesn't
      // load; its lines are kept too, without a word.
      if (done.exitCode !== 0 && done.exitCode !== 3) console.error(`exports: ${p} doesn't load; its \`using\` lines are kept`);
      writeFileSync(kept, done.exitCode === 0 ? `ok\n${done.stdout.toString()}` : done.exitCode === 3 ? "not a module\n" : "failed\n");
    }
    const [status, ...names] = readFileSync(kept, "utf8").split("\n");
    if (status === "ok") out.set(p, new Set(names.filter((n) => n !== "")));
  }
  return out;
}

function extractAll(commit: string, files: string[]): Extracted[] {
  const root = tree(commit);
  const source = `Julia ${referenceJulia()} (${commit.slice(0, 10)})`;
  const read = shapes(root, files);
  const exports = exportsOf(packagesOf(read));
  // Programs are written to `build/julia_tests/programs/`, beside the tree's `src/COMMIT`.
  // Whether a helper file a test file includes uses Test without loading it, read once a file.
  const needsTest = new Map<string, boolean>();
  const helperTest = (file: string) => {
    if (!needsTest.has(file)) needsTest.set(file, existsSync(join(root, file)) ? helperNeedsTest(readFileSync(join(root, file), "utf8")) : true);
    return needsTest.get(file) ?? true;
  };
  // What each helper file defines, by the reader, all read at once; one that doesn't read is loaded by
  // every program that may need it.
  const srcs = new Map(read.map((s) => [s.path, readFileSync(join(root, s.path))]));
  const helperPaths = [...new Set(read.flatMap((s) => (s.error !== undefined ? [] : helperFiles(s, srcs.get(s.path) ?? Buffer.alloc(0)))))].filter((f) =>
    existsSync(join(root, f)),
  );
  const defined = new Map(shapes(root, helperPaths).flatMap((h) => (h.error !== undefined ? [] : [[h.path, helperDefines(h)] as const])));
  const helpers: Helpers = { needsTest: helperTest, defines: (file) => defined.get(file) };
  return read.flatMap((s) => (s.error !== undefined ? [] : extract(s, srcs.get(s.path) ?? Buffer.alloc(0), source, `../src/${commit}`, exports, helpers)));
}

// ---- survey

/**
 * The survey's table: per group (Base's `test/`, each stdlib package, the totals; or each file, `byFile`),
 * the tests by kind, need and skip.
 */
export function survey(all: Extracted[], byFile = false): string {
  const groups = new Map<string, Map<string, number>>();
  const add = (g: string, col: string) => {
    const m = groups.get(g) ?? new Map<string, number>();
    m.set(col, (m.get(col) ?? 0) + 1);
    groups.set(g, m);
  };
  for (const x of all) {
    const std = x.path.startsWith("stdlib/");
    for (const g of [byFile ? x.path : std ? `stdlib/${x.path.split("/")[1]}` : "test", std ? "= stdlib" : "= Base", "= all"]) {
      add(g, x.need ?? x.skip ?? "?");
      add(g, `kind:${x.kind}`);
    }
  }
  const kinds = ["test", "throws", "broken", "skip", "other_test"];
  const cols = [...NEEDS, ...SKIPS];
  const lines = [["group", ...kinds.map((k) => `@${k}`), ...cols.map((c) => (SKIPS.includes(c as (typeof SKIPS)[number]) ? `skip:${c}` : c))].join("\t")];
  for (const [g, m] of [...groups].sort(([a], [b]) => byCodePoint(a, b))) {
    lines.push([g, ...kinds.map((k) => String(m.get(`kind:${k}`) ?? 0)), ...cols.map((c) => String(m.get(c) ?? 0))].join("\t"));
  }
  return `${lines.join("\n")}\n`;
}

// ---- run

/** How a run ended and what it printed: the status line (`ok`, or its error's first line), and stdout. */
export interface Outcome {
  status: string;
  stdout: string;
  timedOut: boolean;
  /** For an error, the program's lines its stack trace names (`@ … prog.jl:4:5`, `in expression starting at prog.jl:3`). */
  lines?: number[];
  /**
   * For output past `MAX_OUTPUT` bytes: how many it printed in all, and their SHA-256. `stdout` is then the
   * first `MAX_OUTPUT` bytes only.
   */
  bytes?: number;
  digest?: string;
  /** For a run of Verne that failed, what its development mode (`VERNE_DEV=1`, #2879) said about it. */
  dev?: DevNote;
}

/** The lines of `file` (a program's path) that an error's stack trace in `stderr` names, in order, once each. */
export function traceLines(stderr: string, file: string): number[] {
  const base = file.split("/").pop() ?? file;
  const esc = base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:^\\s*@ .*|^in expression starting at .*)\\b${esc}:(\\d+)`, "gm");
  return [...new Set([...stderr.matchAll(re)].map((m) => Number(m[1])))];
}

/** A run's status line, as `regenerate.sh` reads Julia's: `ok`, or the error's first line, less `ERROR: LoadError: `. */
export function statusOf(exit: number | null, stderr: string): string {
  if (exit === 0) return "ok";
  for (const line of stderr.split("\n")) {
    const m = /^ERROR: (?:LoadError: )?(.*)$/.exec(line);
    if (m) return m[1] ?? "";
  }
  return `exit ${exit}`;
}

/**
 * The most of a run's output that is held. One of `setprecision(10_000) do`'s programs, which prints a
 * 10,000-bit number a turn, once grew the tool past its memory while it held all of it. Past the bound a
 * run goes on, and the rest is only counted and hashed: 31 programs, tests inside loops of 10^4 to 10^6
 * turns (test/ranges.jl's `loop_range_values`, test/core.jl's `resize!(A, 1048577)`), print 1 to 135 MB
 * in a few seconds, and are judged by the hash (`judge`).
 */
export const MAX_OUTPUT = 1 << 20;

/** A stream read in full: its first `max` bytes as text, how many bytes it had, and their SHA-256. */
export async function readBounded(stream: ReadableStream<Uint8Array>, max: number): Promise<{ text: string; bytes: number; digest: string }> {
  const chunks: Uint8Array[] = [];
  const hash = createHash("sha256");
  let bytes = 0;
  for await (const chunk of stream) {
    hash.update(chunk);
    if (bytes < max) chunks.push(chunk.subarray(0, max - bytes));
    bytes += chunk.length;
  }
  return { text: Buffer.concat(chunks).toString("utf8"), bytes, digest: hash.digest("hex") };
}

/**
 * A run of `cmd` on `file`, killed after `seconds`. A run of Verne (`dev`) is in its development mode
 * (#2879), whose lines after a failed run's report go to `Outcome.dev`; the status line and the trace's
 * lines are read from the report, before them.
 */
async function runOne(cmd: string[], file: string, seconds: number, dev = false): Promise<Outcome> {
  const env = dev ? { ...process.env, ...DEV_ENV } : process.env;
  const p = Bun.spawn([...cmd, file], { cwd: BUILD, env, stdout: "pipe", stderr: "pipe", stdin: "ignore" });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    p.kill(9);
  }, seconds * 1000);
  const [out, stderr] = await Promise.all([readBounded(p.stdout, MAX_OUTPUT), new Response(p.stderr).text()]);
  const exit = await p.exited;
  clearTimeout(timer);
  const stdout = out.text;
  const over = out.bytes > MAX_OUTPUT ? { bytes: out.bytes, digest: out.digest } : {};
  // A `capped` run killed by its own `timeout` (exit 137, not at the cap) ran out of time too.
  if (exit === 137 && !stderr.includes("memory cap") && cmd[0]?.endsWith("probe.sh")) timedOut = true;
  return outcomeOf(exit, stdout, stderr, file, dev, timedOut, over);
}

/** A run's outcome from its exit status and what it wrote. */
function outcomeOf(exit: number | null, stdout: string, stderr: string, file: string, dev: boolean, timedOut: boolean, over: { bytes?: number; digest?: string }): Outcome {
  const status = timedOut ? "timeout" : statusOf(exit, stderr);
  if (status === "ok" || timedOut) return { status, stdout, timedOut, ...over };
  const note = dev ? devNote(stderr) : undefined;
  return { status, stdout, timedOut, ...over, lines: traceLines(stderr, file), ...(note === undefined ? {} : { dev: note }) };
}

/** One answer of a `VERNE_BATCH` process: to which ask, what came of it, and how long it took. */
export type Answer = (ask: string, o: Outcome, ms: number) => void | Promise<void>;

/**
 * Runs `asks` (`r PATH` or `m PATH`) on `bin`, a binary that makes Base's process once and copies it for each
 * program (`crates/verne/cli/batch`), and gives each answer to `answered` as it comes. Its answer to an ask is
 * `CODE OUT ERR\n`, then the two streams. A program that is silent for `limit` seconds is a timeout, and the process
 * ends; one that the process ends at runs once more by itself, and then that is its outcome. Either way another
 * process goes on with the rest, if a small program still runs (`alive`): when none does, it is the binary or the
 * way to it that fails, not the program, and the count stops (exit 3).
 */
export async function runBatch(bin: string[], asks: string[], limit: number, alive: () => Promise<boolean>, answered: Answer): Promise<void> {
  let left = asks;
  while (left.length > 0) {
    const got = await batchOnce(bin, left, limit, answered);
    left = left.slice(got.n);
    const ask = left[0];
    if (ask === undefined) return;
    if (!(await alive())) throw new Exit("the batch binary doesn't answer even a small program: the count stops here", 3);
    if (got.timedOut) await answered(ask, { status: "timeout", stdout: "", timedOut: true }, limit * 1000);
    else {
      const again = await batchOnce(bin, [ask], limit, answered);
      if (again.n === 0) await answered(ask, { status: again.timedOut ? "timeout" : `exit ${again.exit}`, stdout: "", timedOut: again.timedOut }, again.ms);
    }
    left = left.slice(1);
  }
}

/** One process of a batch binary on `asks`: how many it answered, and how it ended. */
async function batchOnce(bin: string[], asks: string[], limit: number, answered: Answer): Promise<{ n: number; timedOut: boolean; exit: number; ms: number }> {
  const p = Bun.spawn(bin, { cwd: BUILD, env: { ...process.env, ...DEV_ENV }, stdin: Buffer.from(`${asks.join("\n")}\n`), stdout: "pipe", stderr: "ignore" });
  let timedOut = false;
  const kill = () => {
    timedOut = true;
    p.kill(9);
  };
  let timer = setTimeout(kill, limit * 1000);
  let parts: Buffer[] = [];
  let size = 0;
  let needs = 0;
  let n = 0;
  let last = performance.now();
  for await (const part of p.stdout) {
    parts.push(Buffer.from(part));
    size += part.length;
    if (size < needs) continue;
    let held: Buffer = Buffer.concat(parts);
    for (;;) {
      const nl = held.indexOf(10);
      if (nl < 0) break;
      const [code = 0, out = 0, err = 0] = held.subarray(0, nl).toString("latin1").split(" ").map(Number);
      const end = nl + 1 + out + err;
      needs = end;
      if (held.length < end) break;
      needs = 0;
      clearTimeout(timer);
      const bytes = held.subarray(nl + 1, nl + 1 + out);
      const ask = asks[n++] ?? "";
      const over = out > MAX_OUTPUT ? { bytes: out, digest: createHash("sha256").update(bytes).digest("hex") } : {};
      const o = outcomeOf(code, bytes.subarray(0, MAX_OUTPUT).toString("utf8"), held.subarray(nl + 1 + out, end).toString("utf8"), ask.slice(2), true, false, over);
      const now = performance.now();
      await answered(ask, o, now - last);
      last = performance.now();
      held = held.subarray(end);
      timer = setTimeout(kill, limit * 1000);
    }
    parts = [held];
    size = held.length;
  }
  const exit = await p.exited;
  clearTimeout(timer);
  // Killed between two answers, when none was left to give, is no timeout.
  return { n, timedOut: timedOut && n < asks.length, exit, ms: performance.now() - last };
}

/** `f` over `items`, at most `jobs` at once, the results in `items`' order. */
async function pool<T, R>(items: T[], jobs: number, f: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(jobs, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await f(items[i] as T);
      }
    }),
  );
  return out;
}

/**
 * A program's verdict. `julia_error` and `no_throw` are the extractor's failures: Julia didn't do what the
 * test did. A `@test_throws` program whose Julia error comes from its setup, not the test's own lines
 * (`inSetup`), is `julia_error` too (`in setup: …`), however Verne fails.
 */
export interface Verdict {
  id: string;
  verdict: "agree" | "differ" | "known" | "refused" | "julia_error" | "no_throw" | "timeout" | "skipped";
  detail: string;
  hash: string;
}

const fileName = (id: string) => `${id.replace(/[/:#]/g, "_")}.jl`;
/** An outcome as compare.ts reads output: bytes in a `latin1` string, the program's path written `FILE`. */
const shown = (o: Outcome, path: string) =>
  normalize(Buffer.from(`${o.status}\n${o.stdout}`, "utf8").toString("latin1"), ["paths"], { path, home: homedir() });

/**
 * Whether Verne's outcome agrees with Julia's, for a program of kind `kind` (`test` or `throws`).
 * `lacks(NAME)` says whether NAME is one of Base's or Core's that the program reads, or a macro's: Verne
 * stopping at `UndefVarError` for one (`include`, `@test`), where Julia doesn't, lacks it, a refusal
 * (`lacks include`), not a difference.
 */
export function judge(
  kind: string,
  julia: Outcome,
  verne: Outcome,
  path: string,
  lacks: (name: string) => boolean = () => false,
  test?: [number, number],
): Omit<Verdict, "id" | "hash"> {
  if (julia.timedOut) return { verdict: "julia_error", detail: "timeout" };
  if (kind === "test" && julia.status !== "ok") return { verdict: "julia_error", detail: julia.status };
  if (kind === "throws" && julia.status === "ok") return { verdict: "no_throw", detail: "" };
  if (kind === "throws" && inSetup(julia, test)) return { verdict: "julia_error", detail: `in setup: ${julia.status}` };
  if (verne.timedOut) return { verdict: "timeout", detail: "" };
  const refusal = /not supported by verne yet:? ?(.*)$/.exec(verne.status);
  // A refusal with no code is named by what the development mode says of it (#2879): its exception or its statement.
  if (refusal) return { verdict: "refused", detail: refusalDetail(refusal[1] || UNNAMED, verne.dev) };
  const undefined_ = /^UndefVarError: `([^`]+)` not defined/.exec(verne.status);
  if (undefined_ && lacks(undefined_[1] ?? "") && julia.status !== verne.status) return { verdict: "refused", detail: `lacks ${undefined_[1]}` };
  const why = agree(shown(julia, path), shown(verne, path), ["float"], path, []);
  if (why !== null) return { verdict: "differ", detail: `${verne.status} | ${why.split("\n")[0]}` };
  // Past the held bytes, the two must print the same bytes: a float printed otherwise there differs.
  if (julia.bytes !== verne.bytes || julia.digest !== verne.digest) {
    const size = (o: Outcome) => o.bytes ?? Buffer.byteLength(o.stdout);
    return { verdict: "differ", detail: `${verne.status} | the output differs past its first ${MAX_OUTPUT} bytes: ${size(verne)} bytes against ${size(julia)}` };
  }
  return { verdict: "agree", detail: "" };
}

/**
 * Whether Julia's error came from the program's setup, not the test's own lines: no line of its stack
 * trace is among them. Such a program tests nothing, even when Verne fails the same way (13 programs of
 * test/core.jl once agreed so, on a stray `(::Union{C14919,D14919})() = …` that named undefined types).
 * Unknown (no lines, or no test lines) is not setup.
 */
export function inSetup(julia: Outcome, test?: [number, number]): boolean {
  const lines = julia.lines ?? [];
  if (test === undefined || lines.length === 0) return false;
  return !lines.some((n) => n >= test[0] && n <= test[1]);
}

type Judged = Omit<Verdict, "id" | "hash">;

/**
 * One verdict from the two evaluators' (#1566): the recursion's, unless it agrees and the machine's
 * doesn't, which then stands, marked `[--machine]`. (The machine is run only when the recursion agrees.)
 */
export function bothPasses(recursion: Judged, machine: Judged): Judged {
  if (recursion.verdict !== "agree" || machine.verdict === "agree") return recursion;
  return { ...machine, detail: `[--machine] ${machine.detail}` };
}

/** A verdict with the known differences applied: a listed program that differs is `known`, with why. */
export function withKnown(v: Judged, why: string | undefined): Judged {
  return why !== undefined && v.verdict === "differ" ? { verdict: "known", detail: `${why} | ${v.detail}` } : v;
}

/** How a count runs: which part of it, how many at once, the limit for one program, and where its rows go. */
interface Counting {
  files: string[];
  rows: string;
  part: [number, number];
  jobs: number;
  limit: number;
  /** A program that runs the batch binary, given its path: on another machine, say. */
  through?: string;
}

/** Programs that one batch process runs: few enough that they are shared out evenly, and a start takes under 0.1 s. */
const BATCH_ASKS = 50;
/** Seconds between two lines of progress. */
const PROGRESS = 30;

/** The batch binary's start process against this tree's (`lib/stored_process.ts`); refused when they differ. */
function checkStored(batch: string): void {
  const printer = process.env.VERNE_PRELUDE_PRINT ?? join(ROOT, "bazel-bin", cratePath("prelude_laws"), "print", "prelude_print_unproved");
  if (!existsSync(printer)) throw new Exit(`error: no ${printer}, which says what process VERNE_BATCH must start from: bazel build //crates/verne/prelude_laws/print:prelude_print_unproved`, 2);
  // It works the process out, which takes minutes: what it said is kept, by its own bytes.
  const program = readFileSync(printer);
  const kept = join(storeDir(), "prelude-bytes", createHash("sha256").update(program).digest("hex"));
  if (!existsSync(kept)) {
    console.error("working out the process that VERNE_BATCH must start from: some minutes, once for each state of Base");
    const p = Bun.spawnSync([printer], { stdin: Buffer.from("bytes\n"), stdout: "pipe", stderr: "pipe" });
    if (p.exitCode !== 0) throw new Exit(`error: ${printer} fails: ${p.stdout.toString().slice(0, 300)}`, 2);
    mkdirSync(dirname(kept), { recursive: true });
    writeFileSync(`${kept}.${process.pid}`, p.stdout);
    renameSync(`${kept}.${process.pid}`, kept);
  }
  const texts = preludeTexts(readFileSync(join(ROOT, cratePath("lower"), "src", "prelude_text.rt"), "utf8"));
  const why = staleProcess(readFileSync(batch), program, readFileSync(kept, "utf8"), texts);
  if (why !== undefined) throw new Exit(`error: ${batch}: ${why}. Build it from this tree: bazel build //crates/verne/cli/batch:batch_unproved`, 2);
}

/** The verdicts of a report from a count's rows, with the known differences applied. */
const verdictsOf = (rows: Row[], known: Map<string, string>): Verdict[] =>
  [...rows]
    .sort((a, b) => a.n - b.n)
    .map((r) => ({ id: r.id, hash: r.hash, ...withKnown({ verdict: r.verdict as Verdict["verdict"], detail: r.detail }, known.get(r.id)) }));

/**
 * Runs the tests of `all` that are in the count's part, and keeps each result in `c.rows` as it comes: a count that
 * was stopped goes on where it stopped (`lib/julia_tests_rows.ts`). Throws `Exit` with status 3 if a test has no result.
 */
async function runAll(all: Extracted[], known: Map<string, string>, c: Counting): Promise<Verdict[]> {
  requireReferenceJulia();
  if (!existsSync(verneBinary())) throw new Exit(`error: no ${verneBinary()}: bazel build //crates/verne/cli/verne`, 2);
  requireFresh(verneBinary());
  const programs = join(BUILD, "programs");
  mkdirSync(programs, { recursive: true });
  const julia = juliaCommand();
  const identity = juliaIdentity(julia);
  const cache = join(storeDir(), "julia-tests");
  mkdirSync(cache, { recursive: true });
  const batch = process.env.VERNE_BATCH;
  const items = all.map((x, n) => ({ x, n, hash: x.program === undefined ? "" : programHash(x.program), path: join(programs, fileName(x.id)) }));
  type Item = (typeof items)[number];
  const mine = items.filter((i) => inPart(i.x.id, c.part));
  const key = createHash("sha256").update(identity).update(`\0${c.limit}\0${process.env.VERNE_STDLIB ?? ""}\0`);
  for (const b of [verneBinary(), ...(batch === undefined ? [] : [batch])]) key.update(createHash("sha256").update(readFileSync(b)).digest());
  for (const i of items) key.update(`${i.x.id} ${i.hash}\n`);
  mkdirSync(dirname(c.rows), { recursive: true });
  const held = openRows(c.rows, { key: key.digest("hex"), total: items.length, part: c.part, files: c.files }, new Set(mine.map((i) => i.n)));
  const rows = held.rows;
  if (rows.length > 0) console.error(`${rows.length} of ${mine.length} results are in ${c.rows}: going on with the rest`);
  if (held.kept !== undefined) console.error(`the results of another or an earlier count are kept as ${held.kept}`);

  const had = new Set(rows.map((r) => r.n));
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.verdict, (counts.get(r.verdict) ?? 0) + 1);
  const keep = (i: Item, v: Judged, ms: number) => {
    const r: Row = { n: i.n, id: i.x.id, hash: i.hash, ms: Math.round(ms), verdict: v.verdict, detail: v.detail };
    held.add(r);
    rows.push(r);
    counts.set(r.verdict, (counts.get(r.verdict) ?? 0) + 1);
  };
  const todo: Item[] = [];
  for (const i of mine) {
    if (had.has(i.n)) continue;
    if (i.x.program === undefined) keep(i, { verdict: "skipped", detail: i.x.skip ?? "" }, 0);
    else {
      writeFileSync(i.path, i.x.program);
      todo.push(i);
    }
  }
  const before = rows.length;
  const start = performance.now();
  const ticker = setInterval(() => console.error(progressLine(rows.length, mine.length, rows.length - before, (performance.now() - start) / 1000, counts)), PROGRESS * 1000);

  /** What Julia gives, run now if it isn't remembered, or if `anew`. */
  const juliaOn = async (i: Item, anew = false): Promise<Outcome> => {
    const program = i.x.program ?? "";
    // A program that loads a file of the tree depends on what the tree holds, too.
    const k = createHash("sha256")
      .update(identity)
      .update("\0")
      .update(program)
      .update(program.includes("include(") ? `\0${EXPORTED.join(" ")}` : "")
      .digest("hex");
    const kept = join(cache, `${k}.json`);
    // A run kept as stopped at the old output bound (`printed more than …`, before 2026-12-26) runs again.
    const keptOutcome = !anew && existsSync(kept) ? (JSON.parse(readFileSync(kept, "utf8")) as Outcome) : undefined;
    if (keptOutcome !== undefined && !keptOutcome.status.startsWith("printed more than")) return keptOutcome;
    const o = await runOne(capped(julia, 300), i.path, 310);
    // A run stopped at the cap or the clock is not Julia's answer: it is not kept.
    if (!o.timedOut && o.status !== "exit 137") writeFileSync(kept, JSON.stringify(o));
    return o;
  };
  const verdict = (i: Item, expected: Outcome, verne: Outcome): Judged =>
    judge(i.x.kind, expected, verne, i.path, (n) => n.startsWith("@") || (i.x.globals ?? []).includes(n), i.x.test);
  /** The recursion's verdict, and Julia's outcome that it was judged by. */
  const first = async (i: Item, verne: Outcome): Promise<{ recursion: Judged; expected: Outcome }> => {
    let expected = await juliaOn(i);
    let recursion = verdict(i, expected, verne);
    // An error Julia's run was kept with before its stack trace's lines were (2026-12-26): when it would
    // agree, Julia runs it again for them, so that an error from setup is told from the test's.
    if (recursion.verdict === "agree" && i.x.kind === "throws" && expected.lines === undefined) {
      expected = await juliaOn(i, true);
      recursion = verdict(i, expected, verne);
    }
    return { recursion, expected };
  };
  const timed = async (i: Item, way: string) => {
    const t = performance.now();
    return { o: await runOne([verneBinary(), way], i.path, c.limit, true), ms: performance.now() - t };
  };
  const single = async (i: Item) => {
    const r = await timed(i, "--recursion");
    let { recursion, expected } = await first(i, r.o);
    // A refusal with no code that the development mode places only in the test's `let` block: the tool
    // narrows it to the statement inside that refused (`lib/julia_tests_narrow.ts`).
    if (recursion.verdict === "refused" && recursion.detail === UNNAMED) {
      const top = Number(/:(\d+)$/.exec(r.o.dev?.at ?? "")?.[1] ?? 0);
      const statement = top > 0 ? await narrowed(i.x.program ?? "", top, i.path) : null;
      if (statement !== null) recursion = { verdict: "refused", detail: refusalDetail(UNNAMED, { statement }) };
    }
    if (recursion.verdict !== "agree") return keep(i, recursion, r.ms);
    const m = await timed(i, "--machine");
    keep(i, bothPasses(recursion, verdict(i, expected, m.o)), r.ms + m.ms);
  };

  const small = join(programs, "small.jl");
  writeFileSync(small, "println(1)\n");
  const bin = batch === undefined ? [] : [...(c.through === undefined ? [] : [c.through]), resolve(batch)];
  const alive = async () => {
    let ok = false;
    await batchOnce(bin, [`r ${small}`], 60, (_, o) => {
      ok = o.status === "ok" && o.stdout === "1\n";
    });
    return ok;
  };
  const many = async (chunk: Item[]) => {
    const by = new Map(chunk.map((i) => [i.path, i]));
    const agreed = new Map<string, { recursion: Judged; expected: Outcome; ms: number }>();
    const of = (ask: string) => by.get(ask.slice(2)) as Item;
    await runBatch(bin, chunk.map((i) => `r ${i.path}`), c.limit, alive, async (ask, o, ms) => {
      const got = await first(of(ask), o);
      if (got.recursion.verdict === "agree") agreed.set(of(ask).path, { ...got, ms });
      else keep(of(ask), got.recursion, ms);
    });
    await runBatch(bin, [...agreed.keys()].map((p) => `m ${p}`), c.limit, alive, (ask, o, ms) => {
      const got = agreed.get(of(ask).path);
      if (got !== undefined) keep(of(ask), bothPasses(got.recursion, verdict(of(ask), got.expected, o)), got.ms + ms);
    });
  };
  try {
    if (batch === undefined) await pool(todo, c.jobs, single);
    else {
      if (todo.length > 0 && !(await alive())) throw new Exit(`error: ${bin.join(" ")} doesn't answer a small program`, 2);
      const chunks: Item[][] = [];
      for (let i = 0; i < todo.length; i += BATCH_ASKS) chunks.push(todo.slice(i, i + BATCH_ASKS));
      await pool(chunks, c.jobs, many);
    }
  } catch (e) {
    if (e instanceof Exit && e.status === 3) throw new Exit(`${e.message}. ${incomplete(mine.length - rows.length, mine.length, c.rows)}`, 3);
    throw e;
  } finally {
    clearInterval(ticker);
  }
  if (rows.length !== mine.length) throw new Exit(incomplete(mine.length - rows.length, mine.length, c.rows), 3);
  return verdictsOf(rows, known);
}

const incomplete = (missing: number, all: number, rows: string) => `INCOMPLETE: ${missing} of ${all} tests have no result. The others are in ${rows}; the same command goes on from there`;

/**
 * Whether a run refused as a program narrowed at top-level line `top` did: with no code, a bare
 * `Unsupported`, in the statement at that line.
 */
export const refusedAsBlock = (o: Outcome, top: number): boolean =>
  o.status.trim() === "not supported by verne yet" && o.dev?.exception === "Unsupported" && (o.dev.at ?? "").endsWith(`:${top}`);

/**
 * The statement inside the block at line `top` of `program` that Verne refused at, by running the program
 * cut short before each of its statements (`narrow`), each from a file beside `path`; null when no cut
 * refuses as the whole did.
 */
async function narrowed(program: string, top: number, path: string): Promise<string | null> {
  const cut = path.replace(/\.jl$/, ".cut.jl");
  try {
    return await narrow(program, top, async (text): Promise<CutRun> => {
      writeFileSync(cut, text);
      const o = await runOne([verneBinary()], cut, 30, true);
      return refusedAsBlock(o, top) ? "same" : o.status.startsWith("ParseError") ? "parse" : "other";
    });
  } finally {
    rmSync(cut, { force: true });
  }
}

/** The most refusal blockers the tally lists. */
export const TALLY_BLOCKERS = 40;

/**
 * The tally: each verdict's count, then the refusals by blocker (`blockerOf`: a refusal code, a name
 * Verne lacks, or what the development mode names; the first `TALLY_BLOCKERS`) and the skips by reason,
 * most first.
 */
export function tally(vs: Verdict[]): string {
  const count = (xs: string[]) => {
    const m = new Map<string, number>();
    for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1] || byCodePoint(a[0], b[0]));
  };
  const lines = count(vs.map((v) => v.verdict)).map(([v, n]) => `${v}\t${n}`);
  const refusals = count(vs.filter((v) => v.verdict === "refused").map((v) => blockerOf(v.detail)));
  const shown = refusals.slice(0, TALLY_BLOCKERS).map(([r, n]) => `  ${n}\t${r}`);
  const rest = refusals.slice(TALLY_BLOCKERS);
  if (rest.length > 0) shown.push(`  ${rest.reduce((a, [, n]) => a + n, 0)}\t(${rest.length} more blockers: julia_tests.ts coverage, rank)`);
  if (refusals.length > 0) lines.push("", "refused, by blocker:", ...shown);
  const skips = count(vs.filter((v) => v.verdict === "skipped").map((v) => v.detail));
  if (skips.length > 0) lines.push("", "not extracted, by why:", ...skips.map(([r, n]) => `  ${n}\t${r}`));
  return `${lines.join("\n")}\n`;
}

/**
 * What a run means for the expected-pass set and the known differences: the set's programs that fail
 * (no longer agree, or are written otherwise), the programs of either that the files no longer give,
 * those outside the set that agree, the known differences that no longer differ, and the programs
 * outside the set that differ and aren't known differences (#3117: a refusal lifted into a wrong answer,
 * as `test/show.jl:3599` was after #2931, passed every gate).
 */
export function ratchet(
  passing: Map<string, string>,
  files: string[],
  vs: Verdict[],
  known: Map<string, string> = new Map(),
): { bad: Verdict[]; missing: string[]; fresh: Verdict[]; stale: Verdict[]; untracked: Verdict[] } {
  const ran = new Set(vs.map((v) => v.id));
  const bad = vs.filter((v) => passing.has(v.id) && (v.verdict !== "agree" || passing.get(v.id) !== v.hash));
  const inFiles = (id: string) => files.includes(id.split(":")[0] ?? "");
  const missing = [...new Set([...passing.keys(), ...known.keys()])].filter((id) => inFiles(id) && !ran.has(id)).sort(byCodePoint);
  const fresh = vs.filter((v) => v.verdict === "agree" && !passing.has(v.id));
  const stale = vs.filter((v) => known.has(v.id) && v.verdict !== "known");
  const untracked = vs.filter((v) => v.verdict === "differ" && !passing.has(v.id) && !known.has(v.id));
  return { bad, missing, fresh, stale, untracked };
}

// ---- rank

/** A row of `tests/refusals/registry.tsv` (#2544): a refusal code's stable name and the issues whose work lifts it. */
export interface Refusal {
  name: string;
  issues: string;
}

/** `tests/refusals/registry.tsv`: `code name crate function issues what`, tab-separated, with a header. */
export function parseRegistry(text: string): Map<number, Refusal> {
  const out = new Map<number, Refusal>();
  const [head = "", ...rows] = text.split("\n");
  const cols = head.split("\t");
  const at = (r: string[], c: string) => r[cols.indexOf(c)] ?? "";
  for (const line of rows) {
    if (line.trim() === "") continue;
    const r = line.split("\t");
    out.set(Number(at(r, "code")), { name: at(r, "name"), issues: at(r, "issues") });
  }
  return out;
}

/** The refusal code in a refused program's detail: `[R3001]`, as Verne prints it after #2544. */
export const refusalCode = (detail: string): number | null => {
  const m = /\[R(\d+)\]/.exec(detail);
  return m ? Number(m[1]) : null;
};

/** A blocker: a refusal code (`R3001 eval.params.type_var`) or, standing in until every site has one, a Base name Verne lacks (`name:map`). */
export interface RankRow {
  blocker: string;
  issues: string;
  /** Refused programs it blocks. */
  programs: number;
  /** Refused programs it alone blocks. */
  alone: number;
  /** Its step in the greedy order (0: not reached), and the programs that step frees. */
  step: number;
  frees: number;
  /** By the call graph (`julia_calls.ts`'s `downstream`): refused programs and functions Verne lacks that have it downstream, and those it alone blocks so. */
  down: Downstream;
  example: string;
}

const noDown = (): Downstream => ({ programs: 0, functions: 0, alone: 0 });

/**
 * Blocking features ranked by how much of the corpus they unblock (#2551): `blocked` gives each refused
 * program its blockers. A program is freed when all its blockers are lifted. `alone` counts the programs
 * a blocker is the only blocker of; the greedy order lifts, at each step, the blocker that frees the most
 * programs (ties: the one in more programs, then by name), until no single blocker frees any. Rows come
 * in greedy order, then by programs.
 */
export function rank(blocked: Map<string, Set<string>>, issues: (b: string) => string = () => ""): RankRow[] {
  const rows = new Map<string, RankRow>();
  for (const [id, bs] of [...blocked].sort(([a], [b]) => byCodePoint(a, b))) {
    for (const b of bs) {
      const row = rows.get(b) ?? { blocker: b, issues: issues(b), programs: 0, alone: 0, step: 0, frees: 0, down: noDown(), example: id };
      row.programs++;
      if (bs.size === 1) row.alone++;
      rows.set(b, row);
    }
  }
  // Each program's blockers not yet lifted; a step frees the programs left with one, the one lifted.
  const left = [...blocked.values()].map((bs) => new Set(bs));
  for (let step = 1; ; step++) {
    const frees = new Map<string, number>();
    for (const bs of left) if (bs.size === 1) for (const b of bs) frees.set(b, (frees.get(b) ?? 0) + 1);
    const best = [...frees].sort(
      ([a, n], [b, m]) => m - n || (rows.get(b)?.programs ?? 0) - (rows.get(a)?.programs ?? 0) || byCodePoint(a, b),
    )[0];
    if (best === undefined) break;
    const row = rows.get(best[0]) as RankRow;
    row.step = step;
    row.frees = best[1];
    for (const bs of left) bs.delete(best[0]);
  }
  const order = (r: RankRow) => (r.step === 0 ? Number.MAX_SAFE_INTEGER : r.step);
  return [...rows.values()].sort((a, b) => order(a) - order(b) || b.programs - a.programs || byCodePoint(a.blocker, b.blocker));
}

/**
 * The rows with their downstream counts (layer 4), and a row for each blocker that only the call graph
 * finds (a function that no refused program calls itself, but that functions it needs call). Rows in the
 * greedy order come first; the rest by what they have downstream, then by programs.
 */
export function withDownstream(rows: RankRow[], down: Map<string, Downstream>, issues: (b: string) => string = () => ""): RankRow[] {
  const by = new Map(rows.map((r) => [r.blocker, r]));
  for (const [b, d] of down) {
    const row = by.get(b) ?? { blocker: b, issues: issues(b), programs: 0, alone: 0, step: 0, frees: 0, down: noDown(), example: "" };
    row.down = d;
    by.set(b, row);
  }
  const order = (r: RankRow) => (r.step === 0 ? Number.MAX_SAFE_INTEGER : r.step);
  const reach = (r: RankRow) => r.down.programs + r.down.functions;
  return [...by.values()].sort(
    (a, b) => order(a) - order(b) || reach(b) - reach(a) || b.programs - a.programs || byCodePoint(a.blocker, b.blocker),
  );
}

/** `rank.tsv`'s text: a header, then a row a blocker. */
export function formatRank(rows: RankRow[]): string {
  const head = "blocker\tissues\tprograms\talone\tgreedy_step\tgreedy_frees\tdownstream_programs\tdownstream_functions\tdownstream_alone\texample\n";
  return (
    head +
    rows
      .map(
        (r) =>
          `${r.blocker}\t${r.issues}\t${r.programs}\t${r.alone}\t${r.step || ""}\t${r.step ? r.frees : ""}\t${r.down.programs}\t${r.down.functions}\t${r.down.alone}\t${r.example}\n`,
      )
      .join("")
  );
}

/**
 * `blockers.tsv`: the issue whose work lifts a blocker that has no refusal code yet (a name Verne
 * lacks), `BLOCKER<TAB>#N[,#M]<TAB>why`, or a pattern of the statements a feature's refusals stop at,
 * `at~REGEX` (`filedIssues`); `#` lines are comments. The feature-order review keeps it.
 */
export function parseBlockers(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split("\n")) {
    if (line.trim() === "" || line.startsWith("#")) continue;
    const [b = "", issues = ""] = line.split("\t");
    if (!/^#\d+(,\s*#\d+)*$/.test(issues.trim())) throw new Exit(`error: blockers.tsv: ${b}: \`${issues}\` is not \`#N[,#M]\``, 2);
    if (b.startsWith("at~"))
      try {
        new RegExp(b.slice(3));
      } catch (e) {
        throw new Exit(`error: blockers.tsv: ${b}: not a pattern: ${(e as Error).message}`, 2);
      }
    out.set(b, issues.trim());
  }
  return out;
}

/** A program's blockers as issues: each blocker's issues, or the blocker itself where none is filed. */
export function asIssues(blocked: Map<string, Set<string>>, issues: (b: string) => string): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const [id, bs] of blocked) out.set(id, new Set([...bs].flatMap((b) => (issues(b) === "" ? [b] : issues(b).split(/,\s*/)))));
  return out;
}

/**
 * Which of `names` (Base's and Core's) the built Verne lacks, as the stand-in for refusals with no code:
 * a name is lacking when `x = (NAME)` doesn't run. Remembered per binary, in
 * `build/julia_tests/names/HASH.tsv` (`NAME<TAB>ok` or the status).
 */
/**
 * `standins.tsv` (#3001): each stand-in of eval's builtins_audit.tsv, the function the call graph names it by
 * (`-` if no program reaches it), its methods there, and the functions Verne lacks that its full call chain
 * meets once it and the other stand-ins run from Base's source (`retirements`), nearest first.
 */
export function formatStandins(g: Graph, lacks: (f: string) => boolean, audit: { key: string; name: string; cls: string; rc1: string }[]): string {
  const known = new Set([...g.calls.keys()].map((m) => fnOf(g, m)));
  const fnFor = (a: { name: string; rc1: string }) => [`${a.rc1}.${a.name}`, `Base.${a.name}`, `Core.${a.name}`, a.name].find((n) => known.has(n));
  const rows = audit.filter((a) => a.cls === "stand-in").map((a) => ({ a, f: fnFor(a) }));
  const got = retirements(g, lacks, new Set(rows.flatMap((r) => (r.f === undefined ? [] : [r.f]))));
  return (
    "key\tname\tfunction\tmethods\tblockers\tchain\n" +
    rows
      .map(({ a, f }) => {
        const r = f === undefined ? undefined : got.get(f);
        return `${a.key}\t${a.name}\t${f ?? "-"}\t${r?.methods ?? 0}\t${r?.blockers.length ?? "-"}\t${r?.blockers.join(",") || "-"}\n`;
      })
      .join("")
  );
}

async function lacking(names: string[]): Promise<Set<string>> {
  const binary = createHash("sha256").update(readFileSync(verneBinary())).digest("hex").slice(0, 16);
  const dir = join(BUILD, "names");
  mkdirSync(dir, { recursive: true });
  const kept = join(dir, `${binary}.tsv`);
  const known = new Map<string, string>();
  if (existsSync(kept)) for (const l of readFileSync(kept, "utf8").split("\n")) if (l) known.set(l.split("\t")[0] ?? "", l.split("\t")[1] ?? "");
  const todo = names.filter((n) => !known.has(n));
  const probes = join(dir, "probes");
  mkdirSync(probes, { recursive: true });
  const got = await pool(todo, JOBS, async (n) => {
    const file = join(probes, `${createHash("sha256").update(n).digest("hex").slice(0, 16)}.jl`);
    writeFileSync(file, `x = (${n})\n`);
    return (await runOne([verneBinary()], file, 30)).status;
  });
  todo.forEach((n, i) => known.set(n, got[i] ?? ""));
  writeFileSync(kept, [...known].sort(([a], [b]) => byCodePoint(a, b)).map(([n, st]) => `${n}\t${st}\n`).join(""));
  return new Set(names.filter((n) => known.get(n) !== "ok"));
}


/**
 * A blocker's issues, as `blockers.tsv` files them: a load's by its module's path or the nearest
 * module above it that has a line (`load:Base.Ryu` by `load:Base`); a statement the development mode or
 * the tool's narrowing names (`at:A = [1]`) by the first line `at~REGEX` whose pattern finds it in the
 * statement, as statements that need one feature are written many ways.
 */
export function filedIssues(filed: Map<string, string>, b: string): string {
  if (b.startsWith("at:") && !filed.has(b)) {
    for (const [key, issues] of filed) if (key.startsWith("at~") && new RegExp(key.slice(3)).test(b.slice(3))) return issues;
    return "";
  }
  if (filed.has(b) || !b.startsWith("load:")) return filed.get(b) ?? "";
  for (let at = b; at.includes("."); ) {
    at = at.slice(0, at.lastIndexOf("."));
    if (filed.has(at)) return filed.get(at) ?? "";
  }
  return "";
}

/**
 * Which `loads` the built Verne can't run, as the stand-in for a `using` or `import` refused without a
 * code: each run alone (one of the program's own modules after an empty `module X end`). Remembered per
 * binary, in `build/julia_tests/names/HASH.loads.tsv`.
 */
async function lackingLoads(all: string[]): Promise<Set<string>> {
  const binary = createHash("sha256").update(readFileSync(verneBinary())).digest("hex").slice(0, 16);
  const dir = join(BUILD, "names");
  mkdirSync(join(dir, "probes"), { recursive: true });
  const kept = join(dir, `${binary}.loads.tsv`);
  const known = new Map<string, string>();
  if (existsSync(kept)) for (const l of readFileSync(kept, "utf8").split("\n")) if (l) known.set(l.split("\t")[0] ?? "", l.split("\t")[1] ?? "");
  const todo = all.filter((l) => !known.has(l));
  const got = await pool(todo, JOBS, async (l) => {
    const [kw = "", path = ""] = l.split(" ");
    const own = /^\.+(?:Main\.)?(\w+)/.exec(path)?.[1];
    const text = own !== undefined ? `module ${own} end\n${kw} .${own}\n` : `${l}\n`;
    const file = join(dir, "probes", `${createHash("sha256").update(text).digest("hex").slice(0, 16)}.jl`);
    writeFileSync(file, text);
    return (await runOne([verneBinary()], file, 30)).status;
  });
  todo.forEach((l, i) => known.set(l, got[i] ?? ""));
  writeFileSync(kept, [...known].sort(([a], [b]) => byCodePoint(a, b)).map(([l, st]) => `${l}\t${st}\n`).join(""));
  return new Set(all.filter((l) => known.get(l) !== "ok"));
}

/** The registry of refusal codes, when #2544's is there. */
function registry(): Map<number, Refusal> {
  const at = join(ROOT, "tests", "refusals", "registry.tsv");
  return existsSync(at) ? parseRegistry(readFileSync(at, "utf8")) : new Map();
}

/**
 * Each refused program of the last run's report, with its blockers: its refusal's code, where Verne
 * printed one, or the name Verne stopped at (`lacks include`); the Base names it reads that Verne lacks
 * (`lacks`); and, by the call graph, the functions
 * it calls that Verne lacks, those it writes bare (`gcd`, not `Base.divgcd`, which lowering may call
 * for a form Verne runs its own way: `Base.literal_pow` for `x^2`); and each module it loads by a
 * `using` or `import` that Verne can't run (`loadLacks`, by `loads`), as `load:PATH`.
 */
export function blockers(
  all: Extracted[],
  report: Verdict[],
  codes: Map<number, Refusal>,
  lacks: Set<string>,
  calls: Graph = emptyGraph(),
  loadLacks: Set<string> = new Set(),
): { blocked: Map<string, Set<string>>; unexplained: string[] } {
  const byId = new Map(all.map((x) => [x.id, x]));
  const refused = report.filter((v) => v.verdict === "refused" && byId.has(v.id));
  const blocked = new Map<string, Set<string>>();
  const unexplained: string[] = [];
  for (const v of refused) {
    const bs = new Set<string>();
    const code = refusalCode(v.detail);
    if (code !== null) bs.add(`R${code} ${codes.get(code)?.name ?? "(unregistered)"}`);
    const lack = /^lacks (.+)$/.exec(v.detail);
    if (lack) bs.add(`name:${lack[1]}`);
    for (const n of byId.get(v.id)?.globals ?? []) if (lacks.has(n)) bs.add(`name:${n}`);
    for (const m of calls.direct.get(v.id) ?? []) {
      const f = fnOf(calls, m);
      if (bare(f) && lacks.has(f)) bs.add(`name:${f}`);
    }
    for (const l of loads(byId.get(v.id)?.program ?? "")) if (loadLacks.has(l)) bs.add(loadBlocker(l));
    // Failing all else, what the development mode named (#2879): the exception or the statement it stopped at.
    const dev = devBlockerOf(v.detail);
    if (bs.size === 0 && dev !== null) bs.add(dev);
    if (bs.size === 0) unexplained.push(v.id);
    else blocked.set(v.id, bs);
  }
  return { blocked, unexplained };
}

// ---- the call graph (layer 4)

/** Verdicts of programs that Julia ran as extracted: the call graph is read for these. */
const RAN = new Set(["agree", "differ", "known", "refused", "timeout"]);

/**
 * One run of the walker over `batch` (`ID<TAB>PATH` lines), given `seconds`: its whole output, or what it
 * wrote before it failed (its last line cut off, if it was) and why.
 */
function walk(batch: string, seconds: number): { out: string; why?: string } {
  const done = Bun.spawnSync(capped(juliaCommand(CALLS), seconds), {
    cwd: BUILD,
    stdin: Buffer.from(batch),
    stdout: "pipe",
    stderr: "pipe",
  });
  const out = done.stdout.toString();
  if (done.exitCode === 0) return { out };
  const err = done.stderr.toString().trim().split("\n");
  const why = done.exitCode === 137 && !err.some((l) => l.includes("memory cap")) ? `no answer in ${seconds} s` : `exit ${done.exitCode}: ${err[err.length - 1] ?? ""}`;
  return { out: out.slice(0, out.lastIndexOf("\n") + 1), why };
}

/**
 * The programs' call graph: `julia_tests_calls.jl` over each file's programs that Julia ran, in batches
 * of `BATCH`, one at a time, each under `tools/shell/probe.sh --mem 1G`. A batch's output is remembered
 * in the reuse store (`julia-tests-calls/`), keyed by the walker, the Julia and the batch's programs. When
 * a batch fails (the memory cap, or no answer in 30 s and half a second a program, where most take 5 to
 * 15 s in all), what it wrote is kept, the program it stopped in is left out with why, and the programs
 * after it run as a batch of their own.
 */
export function callGraph(all: Extracted[], report: Verdict[]): { graph: Graph; failed: Map<string, string> } {
  requireReferenceJulia();
  const ran = new Set(report.filter((v) => RAN.has(v.verdict)).map((v) => v.id));
  const programs = all.filter((x) => x.program !== undefined && ran.has(x.id));
  const dir = join(BUILD, "programs");
  mkdirSync(dir, { recursive: true });
  const cache = join(storeDir(), "julia-tests-calls");
  mkdirSync(cache, { recursive: true });
  const identity = juliaIdentity(juliaCommand());
  const walker = readFileSync(CALLS);
  const graph = emptyGraph();
  const failed = new Map<string, string>();
  const run = (xs: Extracted[]): void => {
    if (xs.length === 0) return;
    const key = createHash("sha256").update(identity).update("\0").update(walker);
    for (const x of xs) key.update("\0").update(x.id).update("\0").update(x.program as string);
    const kept = join(cache, `${key.digest("hex")}.jsonl`);
    if (existsSync(kept)) {
      joinBatch(graph, readFileSync(kept, "utf8"));
      return;
    }
    const lines = xs.map((x) => {
      const path = join(dir, fileName(x.id));
      writeFileSync(path, x.program as string);
      return `${x.id}\t${path}\n`;
    });
    const got = walk(lines.join(""), 30 + Math.ceil(xs.length / 2));
    joinBatch(graph, got.out);
    if (got.why === undefined) {
      writeFileSync(kept, got.out);
      return;
    }
    const at = xs.findIndex((x) => !graph.direct.has(x.id));
    if (at < 0) return;
    failed.set((xs[at] as Extracted).id, got.why);
    console.error(`call graph: ${(xs[at] as Extracted).id} not read: ${got.why}`);
    run(xs.slice(at + 1));
  };
  const byFile = new Map<string, Extracted[]>();
  for (const x of programs) byFile.set(x.path, [...(byFile.get(x.path) ?? []), x]);
  for (const [path, xs] of [...byFile].sort(([a], [b]) => byCodePoint(a, b))) {
    console.error(`call graph: ${path}, ${xs.length} programs`);
    for (let i = 0; i < xs.length; i += BATCH) run(xs.slice(i, i + BATCH));
  }
  return { graph, failed };
}

/** A name of a function that a program writes bare (`gcd`, `==`), not qualified (`Base.divgcd`). */
export const bare = (f: string) => !/^[A-Za-z_][\w!]*\./.test(f);

/** `order.tsv`'s text: the programs in dependency order, each with its verdict and how many functions it reaches and calls. */
export function formatOrder(placed: Placed[], verdicts: Map<string, string>): string {
  return (
    "position\tid\tverdict\treach\tdirect\n" +
    placed.map((p, i) => `${i + 1}\t${p.id}\t${verdicts.get(p.id) ?? ""}\t${p.reach}\t${p.direct}\n`).join("")
  );
}

// ---- coverage (#2862)

/**
 * What a run is measured at, for `report.meta.json`: today's date, the reference Julia, and the Verne the
 * binary is built from: the last commit that changed `crates/` (`+` if `crates/` has changes), so that a
 * run on a tooling branch names the main commit its Verne is, not the branch's own.
 */
function runMeta(commit: string): Measured {
  const git = (...args: string[]) => Bun.spawnSync(["git", "-C", ROOT, ...args]).stdout.toString().trim();
  const dirty = git("status", "--porcelain", "--untracked-files=no", "--", "crates") !== "";
  const verne = git("log", "-1", "--format=%h", "--abbrev=10", "HEAD", "--", "crates");
  return { measured: new Date().toLocaleDateString("en-CA"), verne: `${verne}${dirty ? "+" : ""}`, julia: referenceJulia(), julia_commit: commit };
}

/** The paths of `base/` and `stdlib/` at `commit` (`sourceOf`): a clone's by `git ls-tree`, nothing exported; `@julia_src`'s files. */
function juliaPaths(commit: string): Set<string> {
  const src = sourceOf(commit);
  if (src.kind === "bazel") return new Set(filesUnder(src.dir, ["base", "stdlib"]));
  const out = Bun.spawnSync(["git", "-C", src.dir, "ls-tree", "-r", "--name-only", commit, "base", "stdlib"]);
  if (out.exitCode !== 0) throw new Exit(`error: can't list ${commit} in ${src.dir} (JULIA_SRC): ${out.stderr}`, 2);
  return new Set(out.stdout.toString().split("\n").filter((l) => l !== ""));
}

/** The files (not directories) under `dirs` of `root`, as paths relative to it: what `git ls-tree -r --name-only` lists. */
export function filesUnder(root: string, dirs: string[]): string[] {
  const out: string[] = [];
  const walk = (rel: string) => {
    for (const e of readdirSync(join(root, rel), { withFileTypes: true })) {
      const p = `${rel}/${e.name}`;
      if (e.isDirectory()) walk(p);
      else out.push(p);
    }
  };
  for (const d of dirs) if (existsSync(join(root, d))) walk(d);
  return out.sort(byCodePoint);
}

/**
 * `coverage [--json OUT]`: the last run's report by test file and by area of Julia's code
 * (`areas.tsv`), for the coverage map (`lib/julia_tests_coverage.ts`). With `--json`, written to OUT;
 * either way the areas are printed as a table.
 */
function coverage(commit: string, passing: Map<string, string>, out: string | undefined, reportPath: string = join(BUILD, "report.tsv"), reachPath?: string): number {
  const metaPath = metaBeside(reportPath);
  if (!existsSync(reportPath)) throw new Exit(`error: no ${reportPath}: \`julia_tests.ts run\` (or \`check --all\`) first`, 2);
  if (!existsSync(metaPath)) throw new Exit(`error: no ${metaPath} (a run before #2862, or a \`check\` without \`--all\`, wrote none): \`julia_tests.ts run\` again`, 2);
  const meta = JSON.parse(readFileSync(metaPath, "utf8")) as Measured;
  if (meta.julia_commit !== commit) throw new Exit(`error: the report is of Julia ${meta.julia_commit.slice(0, 10)}, files.txt pins ${commit.slice(0, 10)}: \`julia_tests.ts run\` again`, 2);
  const report = readFileSync(reportPath, "utf8")
    .split("\n")
    .filter((l) => l !== "")
    .map((l) => {
      const [id = "", verdict = "", , detail = ""] = l.split("\t");
      return { id, verdict, detail };
    });
  let rules: AreaRule[];
  try {
    rules = parseAreas(readFileSync(join(DIR, "areas.tsv"), "utf8"));
  } catch (e) {
    throw new Exit(`error: ${(e as Error).message}`, 2);
  }
  const codes = registry();
  const blockersPath = join(DIR, "blockers.tsv");
  const filed = parseBlockers(existsSync(blockersPath) ? readFileSync(blockersPath, "utf8") : "");
  const issues = (b: string) => {
    const code = /^R(\d+)$/.exec(b);
    return code ? (codes.get(Number(code[1]))?.issues ?? "") : filedIssues(filed, b);
  };
  const tree = juliaPaths(commit);
  const label = (b: string) => {
    const code = /^R(\d+)$/.exec(b);
    const name = code ? codes.get(Number(code[1]))?.name : undefined;
    return name ? `${b} ${name}` : b;
  };
  const cov = coverageOf(report, new Set(passing.keys()), rules, issues, meta, (f) => tree.has(f), label);
  if (reachPath !== undefined) {
    let rows: unknown;
    try {
      rows = JSON.parse(readFileSync(reachPath, "utf8"));
    } catch (e) {
      throw new Exit(`error: ${reachPath} isn't stdlib_reach.ts --json's output: ${(e as Error).message}`, 2);
    }
    if (!Array.isArray(rows)) throw new Exit(`error: ${reachPath} isn't stdlib_reach.ts --json's output: not a list of rows`, 2);
    cov.stdlib_reach = reachOf(rows);
  }
  if (out !== undefined) writeFileSync(out, formatCoverage(cov));
  const head = ["area", "files", ...COUNTS].join("\t");
  const row = (name: string, files: number, c: Counts) => [name, String(files), ...COUNTS.map((k) => String(c[k]))].join("\t");
  console.log(`measured ${cov.measured} at Verne ${cov.verne}, Julia ${cov.julia}`);
  console.log(head);
  for (const a of cov.areas) console.log(row(`${a.root}:${a.group}`, a.files, a.counts));
  for (const [r, c] of Object.entries(cov.roots)) console.log(row(`= ${r}`, cov.areas.filter((a) => a.root === r).reduce((n, a) => n + a.files, 0), c));
  console.log(row("= all", cov.files.length + cov.unmapped.length, cov.totals));
  if (cov.unmapped.length > 0) console.log(`not in areas.tsv: ${cov.unmapped.join(", ")}`);
  if (cov.stdlib_reach !== undefined) {
    const loads = cov.stdlib_reach.filter((r) => r.stop === undefined).length;
    console.log(`stdlib reach: ${loads} of ${cov.stdlib_reach.length} packages load in full`);
  }
  if (out !== undefined) console.log(`written: ${out}`);
  return 0;
}

// ---- before and after (#2924)

const USAGE =
  "usage: julia_tests.ts survey [--files] [PATH...] | run [--update] [--report OUT] [COUNTING] [PATH...] | check [--prune] [--all] [COUNTING] | rank | coverage [--report REPORT] [--reach REACH] [--json OUT]\n" +
  "       | extract --out DIR [--at REV] [PATH...] | diff BEFORE AFTER [--ids] [--common] [--top N]\n" +
  "       | join [--report OUT] ROWS...\n" +
  "COUNTING: [--part K/N] [--jobs N] [--limit SECONDS] [--through COMMAND]";

/** Flags that take no value, and options that take one. */
const FLAGS = new Set(["--update", "--files", "--prune", "--ids", "--common", "--all"]);
const VALUED = new Set(["--json", "--report", "--reach", "--out", "--at", "--top", "--part", "--jobs", "--limit", "--through"]);

/** The command line after the command: flags, options with their values, and the rest (paths). */
export function parseArgs(rest: string[]): { flags: Set<string>; values: Map<string, string>; paths: string[] } {
  const flags = new Set<string>();
  const values = new Map<string, string>();
  const paths: string[] = [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i] ?? "";
    if (FLAGS.has(a)) flags.add(a);
    else if (VALUED.has(a)) {
      const v = rest[i + 1];
      if (v === undefined || v.startsWith("--")) throw new Exit(`${a} needs a value\n${USAGE}`, 2);
      values.set(a, v);
      i++;
    } else if (a.startsWith("--")) throw new Exit(`unknown option ${a}\n${USAGE}`, 2);
    else paths.push(a);
  }
  return { flags, values, paths };
}

/** Where a report's `.meta.json` goes: beside it, `report.tsv` → `report.meta.json`. */
export const metaBeside = (report: string): string => `${report.replace(/\.tsv$/, "")}.meta.json`;

/** Where a count keeps its results as they come: beside its report, `report.tsv` → `report.rows`. */
export const rowsBeside = (report: string): string => `${report.replace(/\.tsv$/, "")}.rows`;

/**
 * Writes an extract to `out`: each program as `build/julia_tests/programs/` names it, and `index.tsv`
 * (`lib/julia_tests_diff.ts`). A directory that holds an extract already is replaced; any other that
 * isn't empty is refused, so that nothing else is deleted.
 */
function writeExtract(out: string, all: Extracted[]): IndexRow[] {
  if (existsSync(out) && readdirSync(out).length > 0) {
    if (!existsSync(join(out, "index.tsv"))) throw new Exit(`error: ${out} isn't empty and holds no extract (index.tsv)`, 2);
    rmSync(out, { recursive: true });
  }
  mkdirSync(out, { recursive: true });
  const rows = all.map((x): IndexRow => {
    if (x.program === undefined) return { id: x.id, hash: "-", skip: x.skip ?? "" };
    writeFileSync(join(out, fileName(x.id)), x.program);
    return { id: x.id, hash: programHash(x.program), skip: "" };
  });
  writeFileSync(join(out, "index.tsv"), formatIndex(rows));
  return rows;
}

/** What `extract --at REV` exports of the repository: the tools, the root's marker and the corpus's lists. */
export const EXPORTED_AT = ["MODULE.bazel", "tools", "tests/conformance/julia_tests"];

/**
 * The extract of the tool as it was at `rev`: the tool is exported from git into
 * `build/julia_tests/at/SHA/` (once a commit), shares this tree's export of Julia's, and runs there
 * with this checkout's reuse store. Only a revision whose tool has `extract` can be measured so.
 */
function extractAt(rev: string, out: string, paths: string[]): number {
  const parsed = spawnSync("git", ["rev-parse", "--verify", `${rev}^{commit}`], { cwd: ROOT, encoding: "utf8" });
  if (parsed.status !== 0) throw new Exit(`error: ${rev} names no commit`, 2);
  const sha = parsed.stdout.trim();
  const at = join(BUILD, "at", sha);
  if (!existsSync(join(at, ".done"))) {
    mkdirSync(at, { recursive: true });
    const archive = spawnSync("sh", ["-c", 'r=$0 a=$1; shift; git archive "$r" "$@" | tar -x -C "$a"', sha, at, ...EXPORTED_AT], { cwd: ROOT, encoding: "utf8" });
    if (archive.status !== 0) throw new Exit(`error: can't export ${sha}: ${archive.stderr}`, 2);
    writeFileSync(join(at, ".done"), EXPORTED_AT.join(" "));
  }
  const src = join(BUILD, "src");
  mkdirSync(src, { recursive: true });
  mkdirSync(join(at, "build", "julia_tests"), { recursive: true });
  if (!existsSync(join(at, "build", "julia_tests", "src"))) symlinkSync(src, join(at, "build", "julia_tests", "src"));
  const tool = join(at, "tools", "typescript", "src", "julia_tests.ts");
  if (!existsSync(tool) || !readFileSync(tool, "utf8").includes('command === "extract"'))
    throw new Exit(`error: the julia_tests.ts of ${rev} has no \`extract\` (it came with #2924's layer 5): name a later revision`, 2);
  const done = spawnSync("bun", [tool, "extract", "--out", out, ...paths], { cwd: at, stdio: "inherit", env: { ...process.env, VERNE_REUSE_DIR: storeDir() } });
  return done.status ?? 2;
}

/**
 * `diff BEFORE AFTER`: two extracts (directories, compared by program) or two reports (files, compared by
 * verdict), by test file (`lib/julia_tests_diff.ts`); with `common`, only on the files both hold.
 */
function diffCommand(a: string, b: string, withIds: boolean, top: number, common = false): string {
  const kind = (p: string) => {
    if (!existsSync(p)) throw new Exit(`error: no ${p}`, 2);
    return statSync(p).isDirectory() ? "extract" : "report";
  };
  const [ka, kb] = [kind(a), kind(b)];
  if (ka !== kb) throw new Exit(`error: ${a} is ${ka === "extract" ? "an extract" : "a report"} and ${b} is not`, 2);
  const both = <R extends { id: string }>(x: R[], y: R[]): [R[], R[]] => (common ? onCommonFiles(x, y) : [x, y]);
  if (ka === "report") return formatReportDiff(diffReports(...both(parseReport(readFileSync(a, "utf8")), parseReport(readFileSync(b, "utf8")))), top, withIds);
  const index = (d: string) => {
    if (!existsSync(join(d, "index.tsv"))) throw new Exit(`error: ${d} holds no extract (index.tsv): \`julia_tests.ts extract --out ${d}\``, 2);
    return parseIndex(readFileSync(join(d, "index.tsv"), "utf8"));
  };
  return formatExtractDiff(diffExtracts(...both(index(a), index(b))), withIds);
}

export async function main(argv: string[]): Promise<number> {
  try {
    const [command = "", ...rest] = argv;
    const { flags, values, paths } = parseArgs(rest);
    const update = flags.has("--update");
    const byFile = flags.has("--files");
    const prune = flags.has("--prune");
    const jsonOut = values.get("--json");
    if (command === "diff") {
      const [a, b, ...more] = paths;
      if (a === undefined || b === undefined || more.length > 0) throw new Exit(USAGE, 2);
      console.log(diffCommand(a, b, flags.has("--ids"), Number(values.get("--top") ?? 40), flags.has("--common")).trimEnd());
      return 0;
    }
    const { commit, files } = parseFiles(readFileSync(join(DIR, "files.txt"), "utf8"));
    const passingPath = join(DIR, "passing.txt");
    const passing = parsePassing(existsSync(passingPath) ? readFileSync(passingPath, "utf8") : "");
    const knownPath = join(DIR, "known_differences.txt");
    const known = parseKnown(existsSync(knownPath) ? readFileSync(knownPath, "utf8") : "");
    for (const id of known.keys()) if (passing.has(id)) throw new Exit(`error: ${id} is both in passing.txt and a known difference`, 2);
    if (command === "survey") {
      console.log(survey(extractAll(commit, paths.length > 0 ? paths : allTestFiles(tree(commit))), byFile).trimEnd());
      return 0;
    }
    if (command === "rank") {
      const reportPath = join(BUILD, "report.tsv");
      if (!existsSync(reportPath)) throw new Exit("error: no build/julia_tests/report.tsv: `julia_tests.ts run` first", 2);
      if (!existsSync(verneBinary())) throw new Exit(`error: no ${verneBinary()}: bazel build //crates/verne/cli/verne`, 2);
      const report = readFileSync(reportPath, "utf8")
        .split("\n")
        .filter((l) => l !== "")
        .map((l) => {
          const [id = "", verdict = "", hash = "", detail = ""] = l.split("\t");
          return { id, verdict, hash, detail } as Verdict;
        });
      const verdicts = new Map(report.map((v) => [v.id, v.verdict]));
      const ran = [...new Set(report.map((v) => v.id.split(":")[0] ?? ""))].sort(byCodePoint);
      const all = extractAll(commit, ran);
      const codes = registry();
      const blockersPath = join(DIR, "blockers.tsv");
      const filed = parseBlockers(existsSync(blockersPath) ? readFileSync(blockersPath, "utf8") : "");
      const issues = (b: string) => {
        const code = /^R(\d+) /.exec(b);
        return code ? (codes.get(Number(code[1]))?.issues ?? "") : filedIssues(filed, b);
      };
      const { graph, failed } = callGraph(all, report);
      const placed = order(graph);
      writeFileSync(join(BUILD, "order.tsv"), formatOrder(placed, verdicts));
      const refusedIds = new Set(report.filter((v) => v.verdict === "refused").map((v) => v.id));
      const names = new Set(all.filter((x) => refusedIds.has(x.id)).flatMap((x) => x.globals ?? []));
      for (const m of graph.calls.keys()) names.add(fnOf(graph, m));
      const lacks = await lacking([...names].sort(byCodePoint));
      const loadLacks = await lackingLoads([...new Set(all.filter((x) => refusedIds.has(x.id)).flatMap((x) => loads(x.program ?? "")))].sort(byCodePoint));
      const { blocked, unexplained } = blockers(all, report, codes, lacks, graph, loadLacks);
      const down = downstream(graph, (f) => lacks.has(f), blocked);
      const rows = withDownstream(rank(blocked, issues), down, issues);
      writeFileSync(join(BUILD, "rank.tsv"), formatRank(rows));
      const byIssue = withDownstream(
        rank(asIssues(blocked, issues)),
        downstream(graph, (f) => lacks.has(f), blocked, (b) => issues(b) || b),
      );
      writeFileSync(join(BUILD, "rank_issues.tsv"), formatRank(byIssue));
      const methods = methodsOf(graph);
      const all_ = uses(graph);
      const refusedUse = uses(graph, (id) => refusedIds.has(id));
      const fns = [...all_].sort(([a, x], [b, y]) => (refusedUse.get(b)?.reach ?? 0) - (refusedUse.get(a)?.reach ?? 0) || y.reach - x.reach || byCodePoint(a, b));
      writeFileSync(
        join(BUILD, "functions.tsv"),
        "function\tverne\tmethods\tdirect\treach\trefused_direct\trefused_reach\tcalls\n" +
          fns
            .map(([f, u]) => {
              const r = refusedUse.get(f) ?? { direct: 0, reach: 0 };
              return `${f}\t${lacks.has(f) ? "lacks" : "has"}\t${methods.get(f)?.size ?? 0}\t${u.direct}\t${u.reach}\t${r.direct}\t${r.reach}\t${new Set([...(methods.get(f) ?? [])].flatMap((m) => [...(graph.calls.get(m) ?? [])].map((c) => fnOf(graph, c)))).size}\n`;
            })
            .join(""),
      );
      // eval's stand-ins, each with what its full call chain needs if it is retired to Base's source (#3001),
      // for builtins_rank.ts's `ready`.
      writeFileSync(join(BUILD, "standins.tsv"), formatStandins(graph, (f) => lacks.has(f), parseAudit(readFileSync(join(ROOT, AUDIT), "utf8"))));
      const coded = [...blocked.values()].filter((bs) => [...bs].some((b) => b.startsWith("R"))).length;
      console.log(
        `call graph: ${graph.direct.size} programs, ${graph.calls.size} specialisations of ${methods.size} functions; ${graph.errors.size} read in part, ${failed.size} not read`,
      );
      const devNamed = [...blocked.values()].filter((bs) => [...bs].some((b) => b.startsWith("at:") || b.startsWith("exception:"))).length;
      console.log(
        `${blocked.size + unexplained.length} refused programs: ${coded} with a refusal code, ${devNamed} named only by the development mode (#2879), ${unexplained.length} with no blocker found`,
      );
      console.log(formatRank(rows.slice(0, 30)).trimEnd());
      console.log(`\nall ${rows.length} blockers: build/julia_tests/rank.tsv; by issue: rank_issues.tsv`);
      console.log("the programs in dependency order: build/julia_tests/order.tsv; the functions by use: functions.tsv");
      return 0;
    }
    if (command === "coverage") {
      const from = values.get("--report");
      const reach = values.get("--reach");
      return coverage(commit, passing, jsonOut, from !== undefined ? resolve(from) : undefined, reach !== undefined ? resolve(reach) : undefined);
    }
    if (command === "extract") {
      const out = values.get("--out");
      if (out === undefined) throw new Exit(USAGE, 2);
      const at = values.get("--at");
      if (at !== undefined) return extractAt(at, resolve(out), paths.length > 0 ? paths : files);
      const rows = writeExtract(resolve(out), extractAll(commit, paths.length > 0 ? paths : files));
      console.log(`${rows.filter((r) => r.hash !== "-").length} programs of ${rows.length} tests: ${join(resolve(out), "index.tsv")}`);
      return 0;
    }
    if (command !== "run" && command !== "check" && command !== "join") throw new Exit(USAGE, 2);
    const reportOut = values.get("--report");
    if (reportOut !== undefined && command === "check") throw new Exit(USAGE, 2);
    // `check --all` (#3223) replays every program of every file, as `run` does, so that a program a change
    // turned from refused into a wrong answer (B98's two) fails as an untracked difference.
    const everything = flags.has("--all");
    if (everything && command !== "check") throw new Exit(USAGE, 2);
    const checked = (id: string) => everything || passing.has(id) || known.has(id);
    const joined = command === "join" ? joinRows(paths.map((path) => ({ path, data: readFileSync(path) }))) : undefined;
    if (joined !== undefined && joined.missing > 0) throw new Exit(`INCOMPLETE: ${joined.missing} of ${joined.head.total} tests have no result in these files`, 3);
    const part = parsePart(values.get("--part") ?? "1/1");
    const isPart = part[1] > 1;
    if (isPart && (update || prune)) throw new Exit("--update and --prune need the whole count: join the parts' rows first", 2);
    const whole = (name: string, least: number, otherwise: number) => {
      const v = Number(values.get(name) ?? otherwise);
      if (!Number.isInteger(v) || v < least) throw new Exit(`${name} needs a whole number from ${least}`, 2);
      return v;
    };
    const jobs = whole("--jobs", 1, JOBS);
    const limit = whole("--limit", 1, LIMIT);
    const through = values.get("--through");
    if (through !== undefined && process.env.VERNE_BATCH === undefined) throw new Exit("--through runs VERNE_BATCH, which isn't set", 2);
    const chosen =
      joined !== undefined ? joined.head.files :
      command === "check" && !everything
        ? [...new Set([...passing.keys(), ...known.keys()].map((id) => id.split(":")[0] ?? ""))].sort(byCodePoint)
        : paths.length > 0
          ? paths
          : files;
    // `check`'s report is its own: `rank` reads the last `run`'s, which covers the files.
    // `run --report OUT` writes it elsewhere (a before/after, #2924), and leaves the last report alone; so does a part.
    const name = `${command === "check" ? "check" : "report"}${isPart ? `.${part[0]}-of-${part[1]}` : ""}.tsv`;
    const reportPath = reportOut !== undefined ? resolve(reportOut) : join(BUILD, name);
    mkdirSync(dirname(reportPath), { recursive: true });
    let vs: Verdict[];
    if (joined !== undefined) vs = verdictsOf(joined.rows, known);
    else {
      // Before the tests are extracted, which takes a minute.
      if (process.env.VERNE_BATCH !== undefined) checkStored(process.env.VERNE_BATCH);
      const all = extractAll(commit, chosen);
      const counting = { files: chosen, rows: rowsBeside(reportPath), part, jobs, limit, ...(through === undefined ? {} : { through }) };
      vs = await runAll(command === "check" ? all.filter((x) => checked(x.id)) : all, known, counting);
    }
    writeFileSync(reportPath, vs.map((v) => `${v.id}\t${v.verdict}\t${v.hash}\t${v.detail}\n`).join(""));
    // What `coverage` says the report was measured at: the Verne the binary is taken to be built from
    // (`runMeta`), the date, and the reference Julia.
    // `check --all` covers every file as `run` does, so its report is a coverage map's too (#3236).
    if (command !== "check" || everything) writeFileSync(metaBeside(reportPath), `${JSON.stringify(runMeta(commit))}\n`);
    console.log(tally(vs).trimEnd());
    const { bad, missing: absent, fresh, stale, untracked } = ratchet(passing, chosen, vs, known);
    // A part says nothing of the tests outside it.
    const missing = absent.filter((id) => inPart(id, part));
    if (update) {
      for (const v of fresh) passing.set(v.id, v.hash);
      writeFileSync(passingPath, formatPassing(passing));
      console.log(`\nexpected-pass set: ${fresh.length} added, ${passing.size} in all`);
    } else if (fresh.length > 0) {
      console.log(`\n${fresh.length} programs agree outside the expected-pass set: \`run --update\` adds them`);
    }
    // In dependency order when `rank` has written it: a failure whose program reaches less comes first,
    // and is more likely the cause of those after it.
    const orderPath = join(BUILD, "order.tsv");
    if (existsSync(orderPath)) {
      const at = new Map(readFileSync(orderPath, "utf8").split("\n").slice(1).map((l, i) => [l.split("\t")[1] ?? "", i] as const));
      const pos = (id: string) => at.get(id) ?? Number.MAX_SAFE_INTEGER;
      bad.sort((a, b) => pos(a.id) - pos(b.id));
    }
    for (const v of bad) console.log(`FAIL ${v.id}: ${v.verdict === "agree" ? "extracted otherwise (its hash changed)" : `${v.verdict}: ${v.detail}`}`);
    for (const id of missing) console.log(`FAIL ${id}: no longer extracted`);
    for (const v of untracked) console.log(`FAIL ${v.id}: differs, and isn't a known difference: fix it, or list it with its issue: ${v.detail}`);
    if (prune && stale.length > 0) {
      writeFileSync(knownPath, pruneKnown(readFileSync(knownPath, "utf8"), new Set(stale.map((v) => v.id))));
      for (const v of stale) console.log(`pruned ${v.id}: a known difference that is now ${v.verdict}`);
      return bad.length + missing.length + untracked.length > 0 ? 1 : 0;
    }
    for (const v of stale) console.log(`FAIL ${v.id}: a known difference that is now ${v.verdict}: take it off known_differences.txt (\`check --prune\` does)`);
    return bad.length + missing.length + stale.length + untracked.length > 0 ? 1 : 0;
  } catch (e) {
    if (e instanceof Exit) {
      console.error(e.message);
      return e.status;
    }
    throw e;
  }
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
