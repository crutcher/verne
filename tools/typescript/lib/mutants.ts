/**
 * Mutation testing for proofs (#117; ported from `tools/python/mutants.py`, #829): is each contract
 * strong enough to refuse a wrong body? This module makes the mutants, builds each one (`runJobs`, one
 * at a time, through `lib/plant.ts`'s lock and backups), and reads and writes the records of the ones
 * known to survive. The command line is `src/mutants.ts`; `tools/shell/presubmit.sh` runs its
 * `--check-known` on every record and its `--changed` sample in the full run.
 *
 * - **A mutant** is one small change to one line of a function's body (`OPERATORS`, and a deleted
 *   statement). Contracts, ghost code, comments and tests are left alone (`codeLines`); so is a test
 *   module in a file of its own, declared `#[cfg(test)] mod NAME;` elsewhere (`crateSources`).
 * - **Known survivors** mean the same as the original. A crate lists them in one record for every
 *   file (`tests/mutants/NAME.txt`, matching in any file) or in records one per source file
 *   (`tests/mutants/NAME/FILE.txt`, #1710, matching only there, each stamped with the commit and the
 *   file's git blob it ran at). `Known` reads either kind; a crate keeps one.
 * - **Presubmit's sample** (`--changed`) maps the files a head itself changes (`changedPaths`, #2014)
 *   to libraries (`changedCrates`), and draws from each with Python's own `random.sample` (`pick`), so a
 *   seed draws what the Python tool drew.
 *
 * Output and order match the Python tool's: Python's `\s`, `\w`, `\d` and `\b` know Unicode, so the
 * patterns spell them out (`SPACE`, `WORD`, `\p{Nd}`), paths sort part by part, and strings by code point.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { crateDirs } from "./crate_dirs.ts";
import { crates } from "./crate_size.ts";
import { writeErr, writeOut } from "./output.ts";
import { Planting, PlantError } from "./plant.ts";
import { byCodePoint, comparePaths, Exit, isDir, pyStrip, ROOT, SPACE, splitLines, walk, WORD } from "./toolkit.ts";
import { PyRandom } from "./pyrandom.ts";

const S = SPACE;
const W = WORD;

/** (name, pattern, replacement). A pattern matches within one line of code; each match is one mutant. `null`: n → n + 1. */
export const OPERATORS: [string, RegExp, string | null][] = (
  [
    ["lt-to-le", `(?<=${S})<(?=${S})`, "<="],
    ["le-to-lt", `(?<=${S})<=(?=${S})`, "<"],
    ["gt-to-ge", `(?<=${S})>(?=${S})`, ">="],
    ["ge-to-gt", `(?<=${S})>=(?=${S})`, ">"],
    ["eq-to-ne", `(?<=${S})==(?=${S})`, "!="],
    ["ne-to-eq", `(?<=${S})!=(?=${S})`, "=="],
    ["and-to-or", `(?<=${S})&&(?=${S})`, "||"],
    ["or-to-and", `(?<=${S})\\|\\|(?=${S})`, "&&"],
    ["plus-to-minus", `(?<=${S})\\+(?=${S})`, "-"],
    ["minus-to-plus", `(?<=${S})-(?=${S})`, "+"],
    ["plus-assign-to-minus", `(?<=${S})\\+=(?=${S})`, "-="],
    ["minus-assign-to-plus", `(?<=${S})-=(?=${S})`, "+="],
    ["times-to-plus", `(?<=${S})\\*(?=${S})`, "+"],
    ["div-to-rem", `(?<=${S})/(?=${S})`, "%"],
    ["rem-to-div", `(?<=${S})%(?=${S})`, "/"],
    ["bitand-to-bitor", `(?<=${S})&(?=${S})`, "|"],
    ["bitor-to-bitand", `(?<=${S})\\|(?=${S})`, "&"],
    ["xor-to-bitor", `(?<=${S})\\^(?=${S})`, "|"],
    ["shl-to-shr", `(?<=${S})<<(?=${S})`, ">>"],
    ["shr-to-shl", `(?<=${S})>>(?=${S})`, "<<"],
    ["drop-not", `!(?=[A-Za-z_(])`, ""],
    ["true-to-false", `(?<!${W})true(?!${W})`, "false"],
    ["false-to-true", `(?<!${W})false(?!${W})`, "true"],
    ["literal-plus-one", `(?<![\\p{L}\\p{N}_.])(\\p{Nd}+)(?![\\p{L}\\p{N}_.])`, null],
  ] as const
).map(([name, pattern, repl]) => [name, new RegExp(pattern, "gu"), repl]);

/** Every operator's name, and `delete-statement`: what a record's entry may name. */
export const OPERATOR_NAMES = new Set([...OPERATORS.map(([name]) => name), "delete-statement"]);

const SKIP_LINE = new RegExp(`^${S}*(//|ensures|requires|always|ghost|#\\[|#!\\[|use |pub use |mod |impl Model)`, "u");
const TEST_ATTR = /^#\[(cfg\(test\)|test)\]/u;
const MOD_ITEM = new RegExp(`^(pub(\\(crate\\))? )?mod ${W}+`, "u");
const FN_ITEM = new RegExp(`^(pub(\\(crate\\))? )?(const )?fn (${W}+)`, "u");
const KEEPS_NAME = new RegExp(`^(let|return|break|continue)(?!${W})`, "u");
const LEADING = new RegExp(`^${S}*`, "u");

/** How many times `sub` occurs in `text`, not overlapping (Python's `str.count`). */
const count = (text: string, sub: string) => text.split(sub).length - 1;

/**
 * Indices of the lines that may be changed: inside a function's body, not in a contract, a ghost block,
 * a test, or a comment. A test is a `#[cfg(test)]` module, to its closing brace, or the item after
 * `#[test]` or `#[cfg(test)]` (a function's body; other attributes may come between). With `onlyFn`,
 * only in that function.
 */
export function codeLines(lines: string[], onlyFn: string | null = null): number[] {
  const out: number[] = [];
  let depth = 0;
  let testsDepth: number | null = null; // in a #[cfg(test)] module: the depth outside it
  let pending = false; // a #[test] or #[cfg(test)] waits for its item
  let fnName: string | null = null;
  let fnDepth = 0;
  let inBody = false;
  let fnTest = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const stripped = pyStrip(line);
    let itemIsTest = false;
    if (TEST_ATTR.test(stripped)) pending = true;
    else if (pending && stripped && !stripped.startsWith("#[") && !stripped.startsWith("//")) {
      itemIsTest = true;
      pending = false;
    }
    if (itemIsTest && testsDepth === null && MOD_ITEM.test(stripped) && !stripped.endsWith(";")) testsDepth = depth;
    const m = FN_ITEM.exec(stripped);
    if (m && !inBody) {
      fnName = m[4] ?? "";
      fnDepth = depth;
      inBody = false;
      fnTest = itemIsTest;
    }
    const opens = count(line, "{");
    const closes = count(line, "}");
    // The body starts at the first line that is only `{`, or that ends a signature with `{` (but not a
    // contract's braces, which close on the same line).
    if (fnName !== null && !inBody && (stripped === "{" || (stripped.endsWith("{") && !SKIP_LINE.test(stripped) && m))) {
      inBody = true;
      depth += opens - closes;
      continue;
    }
    depth += opens - closes;
    if (testsDepth !== null && closes && depth <= testsDepth) {
      testsDepth = null;
      continue;
    }
    if (inBody && depth <= fnDepth) {
      fnName = null;
      inBody = false;
      fnTest = false;
      continue;
    }
    if (testsDepth !== null || fnTest || !inBody || SKIP_LINE.test(line) || line.includes("ghost") || !stripped) continue;
    if (onlyFn && fnName !== onlyFn) continue;
    out.push(i);
  }
  return out;
}

/** The value of a run of Unicode decimal digits, as Python's `int` reads it: each digit's place in its run of ten. */
function digitsValue(digits: string): bigint {
  if (/^[0-9]+$/.test(digits)) return BigInt(digits);
  let n = 0n;
  for (const ch of digits) {
    let cp = ch.codePointAt(0) ?? 0;
    let offset = 0;
    while (/^\p{Nd}$/u.test(String.fromCodePoint(cp - 1))) {
      cp--;
      offset++;
    }
    n = n * 10n + BigInt(offset % 10);
  }
  return n;
}

/** Each [operator, new line] that one change to `line` makes. */
export function mutantsOf(line: string): [string, string][] {
  const code = line.split("//")[0] ?? "";
  const out: [string, string][] = [];
  // A statement deleted: one that ends the line, and doesn't bind a name or return.
  const stripped = pyStrip(code);
  if (stripped.endsWith(";") && !KEEPS_NAME.test(stripped) && count(stripped, "(") === count(stripped, ")")) {
    out.push(["delete-statement", `${LEADING.exec(line)?.[0] ?? ""}// ${stripped}`]);
  }
  for (const [name, pattern, repl] of OPERATORS) {
    for (const m of code.matchAll(pattern)) {
      const replacement = repl ?? String(digitsValue(m[1] ?? "") + 1n);
      out.push([name, line.slice(0, m.index) + replacement + line.slice(m.index + m[0].length)]);
    }
  }
  return out;
}

/** Every mutant of a file's lines: [line index, operator, new line]. */
export function allMutants(lines: string[], onlyFn: string | null = null): [number, string, string][] {
  return codeLines(lines, onlyFn).flatMap((i) => mutantsOf(lines[i] ?? "").map(([name, line]): [number, string, string] => [i, name, line]));
}

/** One mutant of a crate: its file (an absolute path), the line's index, the operator and the new line. */
export type Mutant = { path: string; i: number; op: string; line: string };

/** Python's order on `(path, i, op, line)` tuples: the path part by part, then the index, then code points. */
export function compareMutants(a: Mutant, b: Mutant): number {
  return comparePaths(a.path, b.path) || a.i - b.i || byCodePoint(a.op, b.op) || byCodePoint(a.line, b.line);
}

/** A file's text as Python's `read_text` gives it: `\r\n` and `\r` read as `\n`. */
export const readText = (path: string) => readFileSync(path, "utf8").replace(/\r\n?/g, "\n");

/** A file's lines, as the tool mutates them: its text split at each `\n`, so joining them gives it back. */
export const fileLines = (path: string) => readText(path).split("\n");

// The why that `--record` writes for a survivor nobody has read yet. `readKnown` refuses it, so a record
// can't be merged until each one is read.
export const UNREAD = "UNREAD";

/** The key of a record's entry, (operator, changed line stripped). */
export const entry = (op: string, line: string) => `${op}\u0000${line}`;

/** An entry's key back as its operator and changed line. */
export const unentry = (key: string): [string, string] => {
  const at = key.indexOf("\u0000");
  return [key.slice(0, at), key.slice(at + 1)];
};

/** Python's `str.partition(" | ")` and `str.rsplit(" | ", 1)` of an entry's line: [operator, the rest]. */
function partition(line: string): [string, string | null] {
  const at = line.indexOf(" | ");
  return at < 0 ? [line, null] : [line.slice(0, at), line.slice(at + 3)];
}

function rsplitOnce(text: string): string[] {
  const at = text.lastIndexOf(" | ");
  return at < 0 ? [text] : [text.slice(0, at), text.slice(at + 3)];
}

/**
 * The entries of a known-survivors file: (operator, changed line) → why. The operator ends at the first
 * ` | ` and the why starts after the last, so a changed line may hold ` | ` itself (Rattle's `a | b`)
 * and a why may not. A malformed line, or an operator that this tool doesn't have, is an error that
 * names the line; so is a why still UNREAD, unless `unreadOk` (a per-file record, which `--check-known`
 * refuses instead, so that a run can still read it). A missing file lists nothing.
 */
export function readKnown(path: string, unreadOk = false): Map<string, string> {
  const known = new Map<string, string>();
  if (!existsSync(path)) return known;
  splitLines(readText(path)).forEach((line, index) => {
    const n = index + 1;
    if (!pyStrip(line) || pyStrip(line).startsWith("#")) return;
    const [head, rest] = partition(line);
    const parts = rest ? [head, ...rsplitOnce(rest)].map(pyStrip) : [line];
    if (parts.length !== 3 || !parts.every(Boolean)) throw new Exit(`error: ${path}:${n}: expected \`operator | changed line | why\``);
    const [name = "", changed = "", why = ""] = parts;
    if (!OPERATOR_NAMES.has(name)) throw new Exit(`error: ${path}:${n}: no operator is named \`${name}\``);
    if (why === UNREAD && !unreadOk) {
      throw new Exit(
        `error: ${path}:${n}: a survivor that \`--record\` wrote is still ${UNREAD}: read it, then kill it ` +
          "(a stronger contract, or a test) or say why it means the same as the original",
      );
    }
    known.set(entry(name, changed), why);
  });
  return known;
}

/** The listed mutants that no file of the crate makes any more, so that their entries can go, sorted. `files` is each file's lines. */
export function staleKnown(known: Map<string, string>, files: string[][]): [string, string][] {
  const made = new Set(files.flatMap((lines) => allMutants(lines).map(([, name, line]) => entry(name, pyStrip(line)))));
  return [...known.keys()]
    .filter((k) => !made.has(k))
    .map(unentry)
    .sort((a, b) => byCodePoint(a[0], b[0]) || byCodePoint(a[1], b[1]));
}

const TEST_MOD = new RegExp(`(?:^|(?<=\\n))${S}*#\\[cfg\\(test\\)\\]${S}*\\n${S}*(?:pub(?:\\(crate\\))? )?mod (${W}+);`, "gu");

/** A path without its last suffix (Python's `Path.stem` joined to its parent). */
const withoutSuffix = (path: string) => {
  const name = basename(path);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? join(dirname(path), name.slice(0, dot)) : path;
};

/**
 * The files among `paths` that hold a test module declared in another file, `#[cfg(test)] mod NAME;`
 * (lower's `lower_tests.rt`, eval's `builtins_tests.rt`): NAME.rt, or NAME/mod.rt and every file under
 * NAME/, beside a lib.rt, main.rt or mod.rt, or under the directory of the file's own name. `codeLines`
 * can't see their `#[cfg(test)]`, which is in the declaring file.
 */
export function testModuleFiles(paths: string[]): Set<string> {
  const out = new Set<string>();
  for (const p of paths) {
    const here = ["lib.rt", "main.rt", "mod.rt"].includes(basename(p)) ? dirname(p) : withoutSuffix(p);
    for (const m of readText(p).matchAll(TEST_MOD)) {
      const name = m[1] ?? "";
      out.add(join(here, `${name}.rt`));
      const under = `${join(here, name)}/`;
      for (const q of paths) if (q.startsWith(under)) out.add(q);
    }
  }
  return out;
}

/** The crate's source files that may be mutated: every .rt under src/ but tests.rt and a test module in a file of its own. */
export function crateSources(crateDir: string, onlyFiles: string[] = []): string[] {
  const src = join(crateDir, "src");
  if (onlyFiles.length > 0) return onlyFiles.map((f) => join(src, f));
  const paths = walk(src, ".rt").filter((p) => basename(p) !== "tests.rt");
  const tests = testModuleFiles(paths);
  return paths.filter((p) => !tests.has(p));
}

/** `count` of `mutants` drawn with `seed` (Python's `random.Random(seed).sample`), in source order; all of them if there are no more. */
export function pick<T>(mutants: readonly T[], count: number, seed: number, compare: (a: T, b: T) => number): T[] {
  if (mutants.length <= count) return [...mutants];
  return new PyRandom(seed).sample(mutants, count).sort(compare);
}

/** A seed from a commit's hash: its first 8 hex digits, so a sample is the same on each run of one commit, and moves with the next. */
export const commitSeed = (commit: string) => Number.parseInt(commit.slice(0, 8), 16);

/** A crate's one record for every file: tests/mutants/NAME.txt. */
export const knownPathOf = (root: string, name: string) => join(root, "tests/mutants", `${name}.txt`);

/** A crate's records one per source file (#1710): tests/mutants/NAME/, a FILE.txt for src/FILE.rt. */
export const recordsDirOf = (root: string, name: string) => join(root, "tests/mutants", name);

/** Whether the crate has a recorded run: one record for every file, or a record of at least one. */
export const hasRecords = (root: string, name: string) => existsSync(knownPathOf(root, name)) || isDir(recordsDirOf(root, name));

// A per-file record's stamp: the commit it ran at, the file's git blob hash then, and what the run found.
// The blob says whether the file has changed since, even once the commit is squashed away.
export const STAMP = /^# ran at ([0-9a-f]{40}) \(file ([0-9a-f]{40})\): (\d+) mutants, (\d+) killed, (\d+) survived, (\d+) timed out$/;

export type Counts = { mutants: number; killed: number; survived: number; timeout: number };
export type Stamp = { commit: string; blob: string } & Counts;

/** A record's stamp. `survived` counts every survivor, listed or not: the record lists them. */
export const stampLine = (commit: string, blob: string, c: Counts) =>
  `# ran at ${commit} (file ${blob}): ${c.mutants} mutants, ${c.killed} killed, ${c.survived} survived, ${c.timeout} timed out`;

/** A record's stamp, or null if it has none. */
export function readStamp(path: string): Stamp | null {
  for (const line of splitLines(readText(path))) {
    const m = STAMP.exec(line);
    if (m) {
      const [commit = "", blob = "", ...n] = m.slice(1);
      const [mutants = 0, killed = 0, survived = 0, timeout = 0] = n.map(Number);
      return { commit, blob, mutants, killed, survived, timeout };
    }
  }
  return null;
}

/** The file's git blob hash, as `git hash-object` gives it. */
export function blobOf(path: string): string {
  const data = readFileSync(path);
  return createHash("sha1").update(`blob ${data.length}\0`).update(data).digest("hex");
}

/** The record of one source file: src/lex/num.rt's is tests/mutants/NAME/lex/num.txt. */
export const recordPathOf = (root: string, name: string, crateDir: string, source: string) =>
  `${withoutSuffix(join(recordsDirOf(root, name), relative(join(crateDir, "src"), source)))}.txt`;

/**
 * A crate's known survivors. One record for every file (tests/mutants/NAME.txt, or `--known`), whose
 * entries match in any file; or records one per source file (tests/mutants/NAME/FILE.txt, #1710), whose
 * entries match only in their file, and which a file without one doesn't have.
 */
export class Known {
  constructor(
    readonly wholePath: string | null = null,
    readonly whole: Map<string, string> | null = null,
    /** source path → [record path, entries] */
    readonly records = new Map<string, [string, Map<string, string>]>(),
  ) {}

  /** The crate's records; with `known`, that file as the one record for every file. A crate with both kinds is an error: one truth a crate. */
  static load(root: string, name: string, crateDir: string, known: string | null = null): Known {
    if (known !== null) return new Known(known, readKnown(known));
    const whole = knownPathOf(root, name);
    const files = recordsDirOf(root, name);
    if (existsSync(whole) && isDir(files)) {
      throw new Exit(`error: ${name} has both ${relative(root, whole)} and ${relative(root, files)}/: keep one`);
    }
    if (existsSync(whole)) return new Known(whole, readKnown(whole));
    if (!isDir(files)) return new Known(); // no recorded run
    const records = new Map<string, [string, Map<string, string>]>();
    for (const path of walk(files, ".txt")) {
      const source = `${withoutSuffix(join(crateDir, "src", relative(files, path)))}.rt`;
      records.set(source, [path, readKnown(path, true)]);
    }
    return new Known(null, null, records);
  }

  /** Whether the mutant (op, changed line, stripped) of `source` is listed as equivalent. */
  lists(source: string, op: string, line: string): boolean {
    if (this.whole !== null) return this.whole.has(entry(op, line));
    return this.records.get(source)?.[1].has(entry(op, line)) ?? false;
  }

  /** The record that lists, or would list, a mutant of `source`. */
  pathFor(source: string): string | null {
    return this.whole !== null ? this.wholePath : (this.records.get(source)?.[0] ?? null);
  }

  get size(): number {
    if (this.whole !== null) return this.whole.size;
    return [...this.records.values()].reduce((n, [, entries]) => n + entries.size, 0);
  }
}

const libraryCache = new Map<string, Map<string, string>>();

/**
 * Every library this tool can run, name → directory relative to the root: the top-level crates
 * (`crateDirs`), and a library nested in another's directory (#1709), such as
 * `crates/verne/syntax/matchers`, by its target's name when no other package has that name and it
 * isn't a top-level crate's.
 */
export function libraryDirs(root: string = ROOT): Map<string, string> {
  let out = libraryCache.get(root);
  if (out !== undefined) return out;
  const tops = crateDirs(root);
  const topDirs = new Set(tops.values());
  const nested = crates(root).filter((c) => !topDirs.has(c.pkg));
  const counts = new Map<string, number>();
  for (const c of nested) counts.set(c.target, (counts.get(c.target) ?? 0) + 1);
  out = new Map(tops);
  for (const c of nested) if (!tops.has(c.target) && counts.get(c.target) === 1) out.set(c.target, c.pkg);
  libraryCache.set(root, out);
  return out;
}

/** The library NAME, or the one whose package is the path ARG: its name. An error names the choices. */
export function libraryOf(arg: string, dirs: Map<string, string>): string {
  const a = arg.replace(/\/+$/, "");
  if (dirs.has(a)) return a;
  for (const [name, d] of dirs) if (d === a) return name;
  throw new Exit(
    `error: no library named ${a}: give a crate's name (as in crates/GROUP/NAME), a nested library's target name (syntax_matchers), or its package's path`,
  );
}

/**
 * The libraries presubmit's sample maps a change to: every top-level crate, and a nested library once it
 * has a recorded run (its known-survivors file, or a per-file record). Before that, a change under it
 * counts for the crate around it, as it did before #1709.
 */
export function sampledDirs(root: string, dirs: Map<string, string>, tops: Map<string, string>): Map<string, string> {
  return new Map([...dirs].filter(([name]) => tops.has(name) || hasRecords(root, name)));
}

/**
 * The libraries that `paths` (relative to the root) touch: a file under the library's directory (the
 * innermost, for a nested one), or its known-survivors file or a per-file record of it. `dirs` is
 * name → directory. Sorted.
 */
export function changedCrates(paths: string[], dirs: Map<string, string>): string[] {
  const out = new Set<string>();
  const deepest = [...dirs].sort((a, b) => b[1].split("/").length - a[1].split("/").length);
  for (const path of paths) {
    const parts = path.split("/");
    const name = parts.at(-1) ?? "";
    if (parts.length === 3 && parts[0] === "tests" && parts[1] === "mutants" && name.endsWith(".txt")) {
      const stem = name.slice(0, -4);
      if (stem && dirs.has(stem)) {
        out.add(stem);
        continue;
      }
    }
    if (parts.length > 3 && parts[0] === "tests" && parts[1] === "mutants" && dirs.has(parts[2] ?? "")) {
      out.add(parts[2] ?? "");
      continue;
    }
    const hit = deepest.find(([, d]) => path.startsWith(`${d}/`));
    if (hit) out.add(hit[0]);
  }
  return [...out].sort(byCodePoint);
}

/**
 * The files HEAD itself changes against BASE (#2014): those that differ between BASE's tree and HEAD's
 * (two dots) and also changed since their merge base. Either diff alone is wrong somewhere. Since the
 * merge base, a head built on layers that `main` has since squash-merged counts all of them as its own
 * (B30 and B31 sampled `bigint`, which neither touched). Two dots alone, a head behind `main` counts
 * every file `main` gained since as its own. Under a rebase the two agree. presubmit.sh's `--smoke`
 * computes the same set in shell.
 */
export function changedPaths(root: string, base: string, head = "HEAD"): string[] {
  const git = (...args: string[]) => {
    const done = spawnSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
    if (done.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${done.stderr}`);
    return done.stdout;
  };
  const names = (...revs: string[]) => new Set(git("diff", "--no-renames", "--name-only", ...revs).split(/\s+/).filter(Boolean));
  const mergeBase = git("merge-base", base, head).trim();
  const both = names(base, head);
  return [...names(mergeBase, head)].filter((p) => both.has(p)).sort(byCodePoint);
}

/**
 * Whether HEAD's change to `path`, a file of the crate being sampled, can let a mutant elsewhere in the
 * crate survive: a spec (what a contract means), a known-survivors record, a BUILD file (which tests
 * run), or a file with tests in it, on either side. `textOf(path)` is the file's text on each side; a
 * side that has no such file is null. A change elsewhere (a proof, a lemma, another function's body)
 * can't weaken the contract around the mutant.
 */
export function blamesTheHead(path: string, textOf: (path: string) => [string | null, string | null]): boolean {
  const parts = path.split("/");
  const name = parts.at(-1) ?? "";
  if (parts.includes("specs") || (parts[0] === "tests" && parts[1] === "mutants") || name === "BUILD.bazel" || name === "BUILD") return true;
  if (name.includes("test")) return true;
  return textOf(path).some((t) => t !== null && (t.includes("#[test]") || t.includes("cfg(test)")));
}

/**
 * Whether a survivor is `main`'s too, not HEAD's (#2014): its file is the same on both sides, and nothing
 * else HEAD changes in the crate (`crateChanged`, paths relative to the root) blames it. `main` then
 * makes the same mutant, under the same contract and tests, so it survives there too.
 */
export function mainsSurvivor(survivorPath: string, crateChanged: Set<string>, textOf: (path: string) => [string | null, string | null]): boolean {
  return !crateChanged.has(survivorPath) && ![...crateChanged].some((f) => blamesTheHead(f, textOf));
}

export type Verdict = "killed" | "survived" | "timeout";

/** The verdict a build's outcome counts as: a listed survivor is `equivalent`. Also whether a listed mutant is stale (killed now). */
export function classify(verdict: Verdict, listed: boolean): [Verdict | "equivalent", boolean] {
  if (verdict === "survived" && listed) return ["equivalent", false];
  return [verdict, verdict === "killed" && listed];
}

/**
 * Each crate's drawn mutants in turns (#2502): every crate's first, then every crate's second, and so
 * on. `draws` is [key, mutants] in the crates' order; returns [key, k, mutant], with k the mutant's place
 * in its crate's draw, from 0. A budget that ends part way then leaves no crate with none while another
 * has two: in turn, B67 to B69 skipped eval, lower, syntax and cli, the crates whose mutants take
 * longest, which the seed had drawn after the others.
 */
export function roundRobin<K, M>(draws: [K, M[]][]): [K, number, M][] {
  const rounds = Math.max(0, ...draws.map(([, ms]) => ms.length));
  const out: [K, number, M][] = [];
  for (let k = 0; k < rounds; k++) for (const [key, ms] of draws) if (k < ms.length) out.push([key, k, ms[k] as M]);
  return out;
}

// --- building mutants: what the command line runs (src/mutants.ts)

/**
 * What a run reaches outside this module: the repository, Bazel, git, the clock and standard output.
 * `realEnv` is the real one; tests replace parts of it (`mutants.test.ts`).
 */
export type Env = {
  root: string;
  /** Every library this tool can run: name → directory relative to the root. */
  libraryDirs: () => Map<string, string>;
  /** The top-level crates: name → directory. */
  crateDirs: () => Map<string, string>;
  /** A library's target: `//crates/math/nat:nat`, `//crates/verne/syntax/matchers:syntax_matchers`. */
  label: (name: string) => string;
  /** Every test target under the library's directory. */
  crateTests: (name: string) => string[];
  /** A mutant's build and tests, or the crate's as it is. */
  build: (target: string, timeout: number, tests: string[]) => Promise<Verdict>;
  /** The sample's baseline: builds and tests as they are, output shown. Returns the command that failed, or null. */
  warm: (targets: string[], tests: string[]) => Promise<string[] | null>;
  /** The signal that stopped a build, if one did (`interrupted`). */
  interrupted: () => string | null;
  changedPaths: (base: string) => string[];
  /** A file's text at a git revision, or null if it has none there. */
  textAt: (rev: string, path: string) => string | null;
  headCommit: () => string;
  /** Seconds, monotonic. */
  clock: () => number;
  now: () => Date;
  /** Writes a line of output (the newline is added). */
  out: (line: string) => void;
};

function git(root: string, ...args: string[]): string {
  const done = spawnSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
  if (done.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${done.stderr}`);
  return done.stdout;
}

/** The signal that interrupted a build of this run, if one did: the run then stops, exiting 130. */
let signalled: string | null = null;

/** Whether a SIGINT or SIGTERM came while a build ran (`runChild`). */
export const interrupted = () => signalled;

/**
 * Runs `command` in `root`: its exit status, or "timeout" after `timeout` seconds (it is then killed).
 * A SIGINT or SIGTERM while it runs kills it and its children (SIGKILL to its process group) and is
 * kept for `interrupted`, so that a signal sent to this process alone leaves no build running on.
 */
function runChild(command: string[], root: string, timeout: number | null, stdio: "ignore" | "inherit"): Promise<number | "timeout"> {
  return new Promise((done, fail) => {
    // A process group of its own, killed whole: `bazel` is tools/bazel, a script that runs Bazel's client
    // under `flock`, and killing the script alone left the client building.
    const child = spawn(command[0] ?? "", command.slice(1), { cwd: root, stdio, detached: true });
    const killAll = () => {
      try {
        if (child.pid !== undefined) process.kill(-child.pid, "SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
    };
    let timedOut = false;
    const timer = timeout === null ? null : setTimeout(() => {
      timedOut = true;
      killAll();
    }, timeout * 1000);
    const onSignal = (signal: NodeJS.Signals) => {
      signalled = signal;
      killAll();
    };
    process.on("SIGINT", onSignal);
    process.on("SIGTERM", onSignal);
    const end = () => {
      if (timer !== null) clearTimeout(timer);
      process.off("SIGINT", onSignal);
      process.off("SIGTERM", onSignal);
    };
    child.on("error", (e) => {
      end();
      fail(e);
    });
    child.on("close", (status) => {
      end();
      done(timedOut ? "timeout" : (status ?? 1));
    });
  });
}

/**
 * `killed` if the build fails or a test fails, `survived` if both pass, `timeout` if either takes too
 * long. Only the exit status counts, so the output is dropped (a test may print bytes that aren't UTF-8,
 * as syntax_matchers' do).
 */
export async function bazelBuild(root: string, target: string, timeout: number, tests: string[]): Promise<Verdict> {
  for (const command of [["bazel", "build", target], ...(tests.length > 0 ? [["bazel", "test", ...tests]] : [])]) {
    const status = await runChild(command, root, timeout, "ignore");
    if (signalled !== null) return "killed";
    if (status === "timeout") return "timeout";
    if (status !== 0) return "killed";
  }
  return "survived";
}

/** The real `Env`, in the repository at `root`. */
export function realEnv(root: string = ROOT): Env {
  const dirOf = (name: string) => libraryDirs(root).get(name) ?? "";
  return {
    root,
    libraryDirs: () => libraryDirs(root),
    crateDirs: () => crateDirs(root),
    label: (name) => `//${dirOf(name)}:${name}`,
    crateTests: (name) => {
      const done = spawnSync("bazel", ["query", `tests(//${dirOf(name)}/...)`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
      return (done.stdout ?? "").split(/\s+/).filter((t) => t.startsWith("//"));
    },
    build: (target, timeout, tests) => bazelBuild(root, target, timeout, tests),
    // Build `targets` and run `tests` as they are, in one `bazel build` and one `bazel test`, with Bazel's
    // output shown (#2366): a crate that is broken as it is fails here with the compiler's error, in
    // place of a bare "doesn't build" from `build`, which keeps only the exit status.
    warm: async (targets, tests) => {
      for (const command of [["bazel", "build", ...targets], ...(tests.length > 0 ? [["bazel", "test", ...tests]] : [])]) {
        writeOut(`$ ${command.join(" ")}\n`);
        if ((await runChild(command, root, null, "inherit")) !== 0 || signalled !== null) return command;
      }
      return null;
    },
    interrupted,
    changedPaths: (base) => changedPaths(root, base),
    textAt: (rev, path) => {
      const done = spawnSync("git", ["show", `${rev}:${path}`], { cwd: root, maxBuffer: 1 << 28 });
      return done.status === 0 ? done.stdout.toString("utf8") : null;
    },
    headCommit: () => git(root, "rev-parse", "HEAD").trim(),
    clock: () => performance.now() / 1000,
    now: () => new Date(),
    out: (line) => writeOut(`${line}\n`),
  };
}

/** Python's `format(x, ".Nf")`: the nearest, and a tie (exact in binary) to the even digit. */
export function pyFixed(x: number, digits = 0): string {
  const scale = 10 ** digits;
  const scaled = x * scale;
  const floor = Math.floor(scaled);
  const rounded = scaled - floor === 0.5 ? (floor % 2 === 0 ? floor : floor + 1) : Math.round(scaled);
  return (rounded / scale).toFixed(digits);
}

/** Python's `round(x)`, to an integer: a tie to the even one. */
export const pyRound = (x: number) => Number(pyFixed(x, 0));

/** One crate's mutants, built one at a time: the verdicts, the survivors its records don't list, and the listed ones that are killed now. */
export class Run {
  counts = { killed: 0, survived: 0, equivalent: 0, timeout: 0 };
  survivors: Mutant[] = [];
  stale: Mutant[] = [];
  timeouts: Mutant[] = [];
  notRun = 0;
  /** Seconds spent building and testing its mutants. */
  seconds = 0;
  /** Each mutant built, with its verdict. */
  verdicts: (Mutant & { verdict: Verdict | "equivalent" })[] = [];

  constructor(
    readonly name: string,
    readonly known: Known,
  ) {}
}

/** A crate's sources, as `prepare` reads them: each file's lines, and its path relative to the root. */
export type Sources = { linesOf: Map<string, string[]>; rel: Map<string, string> };

/**
 * One mutant to build, for `runJobs`: the crate's `Run`, target and tests, its sources, the mutant, the
 * clock's value past which it isn't started (null: no limit), and the tag its line is printed with.
 */
export type Job = { run: Run; target: string; tests: string[]; sources: Sources; mutant: Mutant; limit: number | null; tag: string };

/**
 * Builds and tests each job's mutant, in order, restoring the files after each. A job past its `limit`
 * isn't started; it is counted in its run's `notRun`, and the first such of a crate is printed. Returns
 * false when the run was interrupted.
 *
 * `lib/plant.ts`'s lock and backups (#713): one run at a time, the files backed up by full path and
 * compared with their backups byte for byte after each mutant, and restored on a signal, or by
 * `bun tools/typescript/src/plant.ts --restore` after `kill -9`.
 */
export async function runJobs(env: Env, jobs: Job[], timeout: number): Promise<boolean> {
  const paths = [...new Set(jobs.map((j) => j.mutant.path))].sort(comparePaths);
  let planting: Planting;
  try {
    planting = new Planting(
      env.root,
      paths.map((p) => relative(env.root, p)),
    ).enter();
  } catch (e) {
    if (e instanceof PlantError) throw new Exit(`error: ${e.message}`);
    throw e;
  }
  try {
    for (const job of jobs) {
      const { run, mutant } = job;
      const { path, i, op, line } = mutant;
      if (job.limit !== null && env.clock() > job.limit) {
        if (!run.notRun) env.out(`  the budget is spent: ${run.name}'s mutants from here on not built`);
        run.notRun += 1;
        continue;
      }
      const lines = job.sources.linesOf.get(path) ?? [];
      writeFileSync(path, [...lines.slice(0, i), line, ...lines.slice(i + 1)].join("\n"));
      const began = env.clock();
      let built: Verdict;
      try {
        built = await env.build(job.target, timeout, job.tests);
      } finally {
        planting.restore();
      }
      run.seconds += env.clock() - began;
      if (planting.interrupted !== null || env.interrupted() !== null) {
        writeErr("interrupted: the files are restored\n");
        return false;
      }
      const [verdict, stale] = classify(built, run.known.lists(path, op, pyStrip(line)));
      run.verdicts.push({ ...mutant, verdict });
      if (stale) run.stale.push(mutant);
      run.counts[verdict] += 1;
      env.out(`${job.tag} ${verdict.padEnd(8)} ${job.sources.rel.get(path)}:${i + 1}: ${op}: ${pyStrip(line)}`);
      if (verdict === "survived") run.survivors.push(mutant);
      else if (verdict === "timeout") run.timeouts.push(mutant);
    }
  } finally {
    planting.exit();
  }
  return true;
}

/** A path relative to the root, as text. */
const relTo = (root: string, path: string) => relative(root, path);

export function report(env: Env, run: Run, sources: Sources, who = ""): void {
  const c = run.counts;
  env.out(`\n${who}${c.killed} killed, ${c.survived} survived, ${c.equivalent} known to be equivalent, ${c.timeout} timed out`);
  for (const { path, i, op, line } of run.survivors) {
    env.out(`  survived ${sources.rel.get(path)}:${i + 1}: ${op}\n    was: ${pyStrip(sources.linesOf.get(path)?.[i] ?? "")}\n    now: ${pyStrip(line)}`);
  }
  for (const { path, op, line } of run.stale) {
    env.out(`  listed in ${relTo(env.root, run.known.pathFor(path) ?? "")} but killed now: ${op} | ${pyStrip(line)}`);
  }
}

/** A crate's directory, sources (their lines and relative names) and every mutant of them. */
export function prepare(env: Env, name: string, onlyFiles: string[] = [], onlyFn: string | null = null) {
  const cratePath = env.libraryDirs().get(name) ?? "";
  const crateDir = join(env.root, cratePath);
  if (!isDir(join(crateDir, "src"))) throw new Exit(`error: ${cratePath}/src isn't a directory`);
  const paths = crateSources(crateDir, onlyFiles);
  const sources: Sources = { linesOf: new Map(paths.map((p) => [p, fileLines(p)])), rel: new Map(paths.map((p) => [p, relTo(env.root, p)])) };
  const mutants: Mutant[] = paths.flatMap((path) => allMutants(sources.linesOf.get(path) ?? [], onlyFn).map(([i, op, line]) => ({ path, i, op, line })));
  return { crateDir, paths, sources, mutants };
}

export const RATES = "build/mutants/rates.tsv";
// `seconds` (#2502), the time its mutants took to build and test, is missing from rows written before it.
export const RATE_FIELDS = ["date", "commit", "crate", "kind", "seed", "sampled", "killed", "survived", "uncovered", "timeout", "seconds"] as const;
export type RateRow = Record<(typeof RATE_FIELDS)[number], string | number>;

/** Whether `source` has a per-file record stamped with the file as it is. */
export function currentRecord(known: Known, source: string): boolean {
  const path = known.records.get(source)?.[0];
  const stamp = path ? readStamp(path) : null;
  return stamp !== null && stamp.blob === blobOf(source);
}

/** Appends one crate's sample to build/mutants/rates.tsv (git-ignored), the kill rates' history. */
export function logRate(root: string, row: RateRow): void {
  const path = join(root, RATES);
  mkdirSync(dirname(path), { recursive: true });
  const header = existsSync(path) ? "" : `${RATE_FIELDS.join("\t")}\n`;
  appendFileSync(path, `${header}${RATE_FIELDS.map((k) => String(row[k])).join("\t")}\n`);
}

/** Each crate's kill rate over every sample in the log: [crate, samples, sampled, killed, last date, seconds a mutant]. The last is the mean over the rows that time their mutants (#2502), or null. */
export function ratesSummary(path: string): [string, number, number, number, string, number | null][] {
  const totals = new Map<string, [number, number, number, string, number, number]>();
  if (existsSync(path)) {
    for (const line of splitLines(readText(path)).slice(1)) {
      const cells = line.split("\t");
      const row = Object.fromEntries(RATE_FIELDS.map((k, n) => [k, cells[n]])) as Record<string, string | undefined>;
      const crate = row.crate ?? "";
      const t = totals.get(crate) ?? [0, 0, 0, "", 0, 0];
      totals.set(crate, t);
      t[0] += 1;
      t[1] += Number.parseInt(row.sampled ?? "", 10);
      t[2] += Number.parseInt(row.killed ?? "", 10);
      const date = row.date ?? "";
      if (byCodePoint(date, t[3]) > 0) t[3] = date;
      if (row.seconds) {
        t[4] += Number.parseInt(row.sampled ?? "", 10);
        t[5] += Number.parseInt(row.seconds, 10);
      }
    }
  }
  return [...totals]
    .sort((a, b) => byCodePoint(a[0], b[0]))
    .map(([crate, t]) => [crate, t[0], t[1], t[2], t[3], t[4] ? t[5] / t[4] : null]);
}

/** Each line of the sample that this starts, `merge_queue.ts presubmit wait` repeats under a PASS (#2366). */
export const WARNING = "warning: mutant sample: ";

/** The options presubmit's sample takes. */
export type SampleArgs = {
  changed: string;
  seed: number | null;
  count: number | null;
  budget: number;
  rateCount: number;
  rateBudget: number;
  timeout: number;
  noTests: boolean;
  test: string[];
  noLog: boolean;
};

/** Python's `time.strftime("%Y-%m-%dT%H:%M:%S")`: the local time. */
function localStamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** The command that reruns one crate's draw, or builds one mutant set. */
export const COMMAND = "bun tools/typescript/src/mutants.ts";

/**
 * Presubmit's sample (#117, #1710). Each changed crate with one record for every file (NAME.txt):
 * `count` mutants, and a survivor its record doesn't list fails. Then each changed crate without one
 * (records per file, or none yet), in an order drawn with the seed: `rateCount` mutants drawn from the
 * whole crate, reported as a kill rate. There, only a survivor in a file whose current record doesn't
 * list it fails; one in a file with no current record is counted, and noted. Every crate's sample is
 * appended to build/mutants/rates.tsv.
 */
export async function sampleChanged(env: Env, args: SampleArgs): Promise<number> {
  const commit = env.headCommit();
  const seed = args.seed ?? commitSeed(commit);
  const count = args.count ?? 4;
  const dirs = sampledDirs(env.root, env.libraryDirs(), env.crateDirs());
  const paths = env.changedPaths(args.changed);
  const names = changedCrates(paths, dirs);
  const crateChanged = new Map(names.map((name) => [name, new Set(paths.filter((f) => changedCrates([f], dirs).join() === name))]));
  const sideCache = new Map<string, [string | null, string | null]>();
  const sides = (path: string): [string | null, string | null] => {
    let s = sideCache.get(path);
    if (s === undefined) {
      s = [env.textAt(args.changed, path), env.textAt("HEAD", path)];
      sideCache.set(path, s);
    }
    return s;
  };
  if (names.length === 0) {
    env.out(`no crate changed since ${args.changed}`);
    return 0;
  }
  const gated = names.filter((n) => existsSync(knownPathOf(env.root, n)));
  const rated = names.filter((n) => !gated.includes(n));
  new PyRandom(seed).shuffle(rated);
  const fresh: [Run, Mutant][] = [];
  const mains: [Run, Mutant][] = [];
  const notes: string[] = [];
  const rates: RateRow[] = [];
  let sampled = 0;
  // Loud, not a failure (#2366): a crate the budget skips, or a sample that built none, is a line that
  // `merge_queue.ts presubmit wait` repeats under PASS, so the lane posts it with the batch. Failing would
  // bounce a batch for its size, not its code, and a rerun meets the same budget.
  const warnings: string[] = [];
  type Planned = { name: string; whole: boolean; nDraw: number; drawn: Mutant[]; crateDir: string; sources: Sources };
  const plan: Planned[] = []; // in the order they are sampled
  for (const name of [...gated, ...rated]) {
    const whole = gated.includes(name);
    if (!whole && args.rateCount <= 0) {
      notes.push(`${name}: skipped, since it has no record for every file and --rate-count is 0`);
      continue;
    }
    const nDraw = whole ? count : args.rateCount;
    const { crateDir, sources, mutants } = prepare(env, name);
    plan.push({ name, whole, nDraw, drawn: pick(mutants, nDraw, seed, compareMutants), crateDir, sources });
  }
  // The baseline, warm and before the budget starts (#2366): every crate to be sampled, built and tested
  // as it is, in one Bazel command each, its output shown. Charged to the budget one crate at a time,
  // cold since the sample runs first (#2014), it spent the whole of B60's: of 6 changed crates, 3 were
  // sampled, and those built 0 mutants.
  const testsOf = new Map(plan.filter((p) => p.drawn.length > 0).map((p) => [p.name, [...(args.noTests ? [] : env.crateTests(p.name)), ...args.test]]));
  if (testsOf.size > 0) {
    env.out(`\nThe ${testsOf.size} crate(s) to sample, built and tested as they are, before the budget starts:`);
    const failed = await env.warm(
      [...testsOf.keys()].map(env.label),
      [...new Set([...testsOf.values()].flat())].sort(byCodePoint),
    );
    if (env.interrupted() !== null) {
      writeErr("interrupted\n");
      return 130;
    }
    if (failed) {
      throw new Exit(
        `error: \`${failed.join(" ")}\` fails before any mutant is made: a crate to sample doesn't build, or its tests don't pass, as it is (Bazel's output is above)`,
      );
    }
  }
  // One queue for every crate, in turns (#2502): each crate's first mutant, then each one's second, and so
  // on. Run a crate at a time, the first crates drawn spent the budget, and lower, eval, syntax and cli,
  // whose mutants take a minute or two each, were skipped in B67, B68 and B69. A crate's first mutant is
  // bound only by --budget, so every changed crate is sampled unless that is spent; a kill-rate crate's
  // later ones, also by --rate-budget, both from the start of the sample.
  const started = env.clock();
  const deadline = started + args.budget;
  const rateDeadline = Math.min(deadline, started + args.rateBudget);
  const runs = new Map<string, Run>();
  const draws: [string, Mutant[]][] = [];
  env.out(`\nThe sample, a mutant of each crate in turn, seed ${seed}:`);
  for (const p of plan) {
    env.out(
      `  ${p.name}: ${p.drawn.length} mutant(s)${p.whole ? "" : " of the whole crate, for a kill rate"} (rerun: ${COMMAND} ${p.name} --count ${p.nDraw} --seed ${seed})`,
    );
    if (p.drawn.length > 0) {
      runs.set(p.name, new Run(p.name, Known.load(env.root, p.name, p.crateDir)));
      draws.push([p.name, p.drawn]);
    }
  }
  const byName = new Map(plan.map((p) => [p.name, p]));
  const turns = roundRobin(draws);
  const jobs: Job[] = turns.map(([name, k, mutant], n) => {
    const p = byName.get(name) as Planned;
    return {
      run: runs.get(name) as Run,
      target: env.label(name),
      tests: testsOf.get(name) ?? [],
      sources: p.sources,
      mutant,
      limit: p.whole || k === 0 ? deadline : rateDeadline,
      tag: `[${n + 1}/${turns.length}] ${name}:`,
    };
  });
  if (!(await runJobs(env, jobs, args.timeout))) return 130;
  for (const p of plan) {
    const run = runs.get(p.name);
    if (run === undefined) continue;
    const { name, whole, sources } = p;
    const known = run.known;
    const kind = whole ? "whole" : isDir(recordsDirOf(env.root, name)) ? "files" : "none";
    if (run.verdicts.length === 0) {
      warnings.push(`${name}: none of its ${run.notRun} mutant(s) built, since the budget is spent`);
      continue;
    }
    sampled += 1;
    report(env, run, sources, `${name}: `);
    if (run.notRun) notes.push(`${name}: ${run.notRun} of its mutants not built, since the budget is spent`);
    // A crate with one record fails on every unlisted survivor; another, only on one in a file whose
    // record is current.
    const failing = run.survivors.filter((m) => whole || currentRecord(known, m.path));
    const uncovered = run.survivors.filter((m) => !failing.includes(m));
    // A survivor `main` has too isn't this head's to fix: it is reported, for the merge coordinator to
    // file or record, and doesn't fail the run (#2014).
    const theirs = failing.filter((m) => mainsSurvivor(relTo(env.root, m.path), crateChanged.get(name) ?? new Set(), sides));
    for (const m of failing) (theirs.includes(m) ? mains : fresh).push([run, m]);
    const c = run.counts;
    const row: RateRow = {
      date: localStamp(env.now()),
      commit: commit.slice(0, 12),
      crate: name,
      kind,
      seed,
      sampled: run.verdicts.length,
      killed: c.killed,
      survived: c.survived + c.equivalent,
      uncovered: uncovered.length,
      timeout: c.timeout,
      seconds: pyRound(run.seconds),
    };
    rates.push(row);
    if (!args.noLog) logRate(env.root, row);
    for (const { path, i, op, line } of uncovered) {
      notes.push(`${name}: survived in a file with no current record, so counted in the rate and not failed: ${sources.rel.get(path)}:${i + 1}: ${op}: ${pyStrip(line)}`);
    }
    for (const { path, op, line } of run.stale) {
      notes.push(`${name}: listed in ${relTo(env.root, known.pathFor(path) ?? "")} but killed now, so its line can go: ${op} | ${pyStrip(line)}`);
    }
    for (const { path, i, op } of run.timeouts) {
      notes.push(`${name}: timed out after ${args.timeout} s, so neither killed nor survived: ${sources.rel.get(path)}:${i + 1}: ${op}`);
    }
  }
  env.out(`\n${names.length} crate(s) changed since ${args.changed}, ${sampled} sampled, in ${pyFixed(env.clock() - started)} s`);
  for (const row of rates) {
    const n = Number(row.sampled);
    const rate = n ? `${pyFixed((100 * Number(row.killed)) / n)}%` : "none built";
    const from = row.kind === "whole" ? "" : `, from the whole crate (${row.kind === "files" ? "per-file records" : "no record yet"})`;
    env.out(`  kill rate: ${row.crate}: ${row.killed} of ${row.sampled} killed (${rate})${from}`);
  }
  for (const note of notes) env.out(`  note: ${note}`);
  for (const warning of warnings) env.out(`${WARNING}${warning}`);
  const where = (run: Run, m: Mutant) => {
    const record = run.known.pathFor(m.path) ?? recordPathOf(env.root, run.name, join(env.root, env.libraryDirs().get(run.name) ?? ""), m.path);
    return `  ${run.name}: ${relTo(env.root, m.path)}:${m.i + 1}: ${m.op}: ${pyStrip(m.line)}\n    would be listed in ${relTo(env.root, record)} as: ${m.op} | ${pyStrip(m.line)} | WHY`;
  };
  if (mains.length > 0) {
    env.out(`\n${mains.length} survivor(s) that ${args.changed} has too, in a file this head doesn't change, so not failed; file each, or record it:`);
    for (const [run, m] of mains) env.out(where(run, m));
  }
  if (fresh.length > 0) {
    env.out(`\n${fresh.length} new survivor(s), not listed as equivalent:`);
    for (const [run, m] of fresh) env.out(where(run, m));
    env.out(
      "A survivor means the contract or the tests don't refuse that change. Either strengthen the contract, or add a test that kills it; or, if it means the same as the original, add a line `operator | the changed line | why` to the crate's record.",
    );
    return 1;
  }
  return 0;
}

/** A record's entry line's [operator, changed line], or null for a comment or a blank. */
export function entryKey(line: string): [string, string] | null {
  if (!pyStrip(line) || pyStrip(line).startsWith("#")) return null;
  const [head, rest] = partition(line);
  return [pyStrip(head), pyStrip(rsplitOnce(rest ?? "")[0] ?? "")];
}

/**
 * Writes each file's record from a whole run of it: the stamp (commit, the file's blob, the counts), the
 * entries it had that are still survivors, and each new survivor with the why UNREAD. Returns 1 if any
 * survivor is unread, so that the run isn't taken as done.
 */
export function record(env: Env, name: string, crateDir: string, run: Run, paths: string[]): number {
  const commit = git(env.root, "rev-parse", "HEAD").trim();
  let unread = 0;
  for (const p of paths) {
    const verdicts = run.verdicts.filter((v) => v.path === p).map((v) => [v.op, pyStrip(v.line), v.verdict] as const);
    const isSurvivor = (v: string) => v === "survived" || v === "equivalent";
    const counts: Counts = {
      mutants: verdicts.length,
      killed: verdicts.filter(([, , v]) => v === "killed").length,
      survived: verdicts.filter(([, , v]) => isSurvivor(v)).length,
      timeout: verdicts.filter(([, , v]) => v === "timeout").length,
    };
    const survivors = new Set(verdicts.filter(([, , v]) => isSurvivor(v)).map(([op, line]) => entry(op, line)));
    const path = recordPathOf(env.root, name, crateDir, p);
    const old = existsSync(path)
      ? splitLines(readText(path))
      : [
          `# Mutants of ${relTo(env.root, p)} that survive because they mean the same as the original (tools/typescript/src/mutants.ts, #1710).`,
          "# Each line: operator | the changed line, as the mutant has it | why it is the same.",
        ];
    const keyOf = (line: string) => {
      const k = entryKey(line);
      return k === null ? null : entry(...k);
    };
    const comments = old.filter((line) => keyOf(line) === null && pyStrip(line) && !STAMP.test(line));
    const kept = old.filter((line) => {
      const k = keyOf(line);
      return k !== null && survivors.has(k);
    });
    const listed = new Set(kept.map(keyOf));
    const added = [...survivors].filter((k) => !listed.has(k)).map((k) => `${unentry(k).join(" | ")} | ${UNREAD}`);
    unread += added.length;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${[...comments, stampLine(commit, blobOf(p), counts), ...kept, ...added].join("\n")}\n`);
    env.out(`recorded ${relTo(env.root, path)}: ${counts.killed} of ${counts.mutants} killed${added.length ? `, ${added.length} survivor(s) to read` : ""}`);
  }
  if (unread) {
    env.out(
      `${unread} survivor(s) are written with the why ${UNREAD}: read each, then kill it (a stronger contract, or a test) or say why it means the same as the original. Until then the record doesn't pass --check-known, which presubmit runs.`,
    );
  }
  return unread ? 1 : 0;
}

/**
 * Each listed survivor is still a mutant of its file (of any file, for a crate's one record); each
 * per-file record is stamped, names a file the crate mutates, and has no why still UNREAD. Builds nothing.
 */
export function checkKnown(env: Env, name: string, crateDir: string, known: Known): number {
  const sources = crateSources(crateDir);
  const cratePath = env.libraryDirs().get(name) ?? "";
  let problems = 0;
  if (known.whole !== null) {
    for (const [op, line] of staleKnown(known.whole, sources.map(fileLines))) {
      env.out(`  ${known.wholePath}: no longer a mutant of ${cratePath}: ${op} | ${line}`);
      problems += 1;
    }
  }
  for (const [source, [path, entries]] of known.records) {
    const relPath = relTo(env.root, path);
    if (!sources.includes(source)) {
      env.out(`  ${relPath}: ${relTo(env.root, source)} isn't one of ${name}'s files to mutate (moved, or deleted?)`);
      problems += 1;
      continue;
    }
    if (readStamp(path) === null) {
      env.out(`  ${relPath}: no stamp: write it with \`${COMMAND} ${name} --file ${relative(join(crateDir, "src"), source)} --all --record\``);
      problems += 1;
    }
    for (const [key, why] of entries) {
      if (why === UNREAD) {
        const [op, line] = unentry(key);
        env.out(`  ${relPath}: a survivor still ${UNREAD}: read it, then kill it (a stronger contract, or a test) or say why it means the same as the original: ${op} | ${line}`);
        problems += 1;
      }
    }
    for (const [op, line] of staleKnown(entries, [fileLines(source)])) {
      env.out(`  ${relPath}: no longer a mutant of ${relTo(env.root, source)}: ${op} | ${line}`);
      problems += 1;
    }
  }
  env.out(`${known.size} listed, ${problems} stale`);
  return problems ? 1 : 0;
}

/** Each source file's record: current (stamped with the file as it is), stale (the file has changed since), or none; and what the current ones' runs found. Builds nothing. */
export function coverage(env: Env, name: string, crateDir: string, known: Known): number {
  const rows: string[] = [];
  let total = 0;
  let covered = 0;
  const found: Counts = { mutants: 0, killed: 0, survived: 0, timeout: 0 };
  for (const source of crateSources(crateDir)) {
    const n = allMutants(fileLines(source)).length;
    total += n;
    const relSrc = relTo(env.root, source);
    if (known.whole !== null) {
      rows.push(`  ${relSrc}: ${n} mutants, in the crate's one record`);
      continue;
    }
    const path = known.records.get(source)?.[0];
    const stamp = path ? readStamp(path) : null;
    if (stamp === null) rows.push(`  ${relSrc}: ${n} mutants, no record`);
    else if (stamp.blob !== blobOf(source)) rows.push(`  ${relSrc}: ${n} mutants, stale: ran at ${stamp.commit.slice(0, 10)}, and the file has changed since`);
    else {
      covered += n;
      for (const k of ["mutants", "killed", "survived", "timeout"] as const) found[k] += stamp[k];
      rows.push(
        `  ${relSrc}: ${n} mutants, current: ran at ${stamp.commit.slice(0, 10)}, ${stamp.killed} killed, ${stamp.survived} survived, ${stamp.timeout} timed out`,
      );
    }
  }
  env.out(rows.join("\n"));
  if (known.whole !== null) {
    env.out(`${name}: one record for every file (${relTo(env.root, known.wholePath ?? "")}), ${total} mutants`);
    return 0;
  }
  const rate = found.mutants ? `, ${pyFixed((100 * found.killed) / found.mutants, 1)}% killed` : "";
  env.out(
    `${name}: current records cover ${covered} of ${total} mutants; their runs: ${found.killed} killed, ${found.survived} survived, ${found.timeout} timed out${rate}`,
  );
  return 0;
}
