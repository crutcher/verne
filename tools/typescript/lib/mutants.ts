/**
 * Mutation testing for proofs (#117; ported from `tools/python/mutants.py`, #829): is each contract
 * strong enough to refuse a wrong body? This module makes the mutants and reads the records of the
 * ones known to survive; `tools/python/mutants.py` still builds them and is the command line until
 * the port's next layer moves both here.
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
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { crateDirs } from "./crate_dirs.ts";
import { crates } from "./crate_size.ts";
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
