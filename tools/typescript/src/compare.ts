#!/usr/bin/env bun
/**
 * How each conformance program's output is compared with Julia's: its `# compare:` modes, and the
 * normalisations they name (#1535; docs/design/fidelity.md, "Comparing output").
 *
 *     bun tools/typescript/src/compare.ts modes [--fallback MODES] FILE...
 *         each FILE's modes, a line each: the path, a tab, the modes. Exits 2 on a header it can't read.
 *     bun tools/typescript/src/compare.ts normalize [--fallback MODES] [--as PATH] [--without MODES] [--merged] FILE
 *         stdin, the output of a run of FILE, normalised by FILE's modes, to stdout. `--as`: the path the
 *         run named FILE by (its absolute path by default); `--without`: modes the caller applies its
 *         own way (binary_check.ts puts paths back into the expectation); `--merged`: stdin is the
 *         merged stream, cut at its first `ERROR: ` (and refused if FILE isn't `merged`).
 *     bun tools/typescript/src/compare.ts agree [--fallback MODES] FILE EXPECTED ACTUAL
 *         whether ACTUAL, a run of FILE, agrees with EXPECTED, Julia's (both already normalised): FILE's
 *         profile differences (`tests/conformance/profile_differences.txt`) applied to EXPECTED, then
 *         byte for byte, or by the `float` relation if FILE is `float`, or the `structure` relation if
 *         it is `structure`. Exits 0 if they agree, and 1 with the first difference on stderr if not.
 *     bun tools/typescript/src/compare.ts untraced
 *         the `untraced` programs under `tests/conformance`, each with the number of user frames its
 *         expectation records: the traces Verne doesn't print yet, as a list.
 *     bun tools/typescript/src/compare.ts structure-check [FILE...]
 *         holds the `structure` relation's reader sound against Julia's own parser: every line of each
 *         FILE that `readValue` reads as a value, `Meta.parse` in the reference Julia reads as the same
 *         tree (`tools/julia/structure_trees.jl`). With no FILE: `tests/conformance/structure_cases.txt`
 *         (whose first part the reader must read, and whose second it must refuse), the two recorded
 *         runs in `compare_testdata/`, and the expectations of every `structure` program. Exits 1 with each line that fails. A line the
 *         reader leaves as text and Julia reads as a value is counted, not failed: text is compared
 *         byte for byte, the stricter way. Needs Julia.
 *
 * MODES is a list such as "paths frames". The home directory for `paths` is `$HOME`.
 *
 * A program's `# compare:` header, or its folder's default (`tests/conformance/compare_defaults.txt`),
 * names its modes, and each mode is one named normalisation of the Relation class, applied to both
 * sides alike. This is the one copy for the tools: `tests/conformance/regenerate.sh` and
 * `tools/shell/compare_julia.sh` use it through the command line above, and
 * `tools/typescript/src/binary_check.ts` calls its functions. The in-process check, `tests/conformance/run_check` (Rattle, `src/compare.rt`), reads the same
 * two files (embedded) and implements the same header reading, float relation, renaming modes and
 * profile differences; a change to either is made to both. The float relation's cases are one file,
 * `tests/conformance/compare_cases.txt`, and the renaming modes' another, `rename_cases.txt` (#1571):
 * each one's tests run them row by row (#1771).
 *
 * The header is a comment among the program's first lines, before its first line of code:
 *
 *     # compare: paths frames
 *
 * Its modes, separated by spaces or commas:
 * - `exact`: nothing is normalised, byte for byte. Alone. A program with no header and no folder
 *   default is `exact`.
 * - `paths`: the program's own path, absolute or with `~` for the home directory, is written `FILE`.
 * - `frames` (#1544): a stack trace is reduced to the *user's* frames, on both sides. In each block
 *   from `Stacktrace:` to the line before `in expression starting at`, a frame is two lines,
 *   ` [N] name(signature)` and `   @ Module file:line:column`. Kept, in order and renumbered from 1:
 *   each frame whose file is the program's own, or, in a multi-file program (`multi/`, #2355), one of
 *   its files, whose directory the tools write `DIR`. Dropped: every other frame (Base's, and Verne's
 *   prelude's), and the `[inlined]` marker. A fold (Julia's box around frames, ending `repeated N
 *   times`) keeps its frames once, then one line ` (repeated)`: the count is Julia's 80,000-entry
 *   buffer, not the program's. A block with no user frame is cut whole. The error line and `in
 *   expression starting at` are outside the block. What an overflow's trace keeps (Julia's buffer
 *   loses the outer frames) is not settled by this mode: such a program stays `untraced`.
 * - `untraced` (#1544; with `frames`): Verne writes no stack trace for this program yet (#1699). The
 *   expectation still records Julia's user frames; `agree` cuts its trace before comparing, and
 *   fails if Verne's side has a `Stacktrace:` line after all, so a mark can't outlive its reason. A
 *   program Verne can trace names `frames` without it, and is compared frame for frame.
 * - `worlds`: in each `@world(NAME, a:b)`, each distinct number is renamed by its order of first
 *   appearance, `1`, `2`, … (#956). Julia's world numbers count every world the process made.
 * - `gensyms`: in each `gensym` name, `##123` or `##x#123`, each distinct number is renamed the same way.
 *   A closure's `#h##0` (a `##` after a name) isn't one, and keeps its number.
 * - `addresses`: each 16-digit hex number, `0x00007f…`, is renamed by its order of first appearance,
 *   written `0x` and the order in 16 hex digits. Any 16-digit hex value is renamed, so a program that
 *   prints one as a value is not `addresses`.
 * - `merged`: stdout and stderr also through one pipe, in the order they happen (#957), up to the first
 *   `ERROR: ` (Julia's report; it may follow output on the same line); recorded (as `.merged`) where
 *   that holds more than stdout alone.
 * - `float` (#1634): the program is in the *float* class, and its output is compared by the float
 *   relation, `floatsAgree`, in place of byte for byte: each float that Julia's `show` writes
 *   (`2.5`, `1.0e-5`, `1.5f0`, `Inf`, `NaN32`) is compared by value, two of one type agreeing when they
 *   are at most `FLOAT_ULPS` (4) floats apart, and any NaN agreeing with any NaN of its type; all other
 *   text, the signs and integers included, stays byte for byte. It is a relation between the two
 *   sides, not a normalisation of each, so `normalize` leaves it out and `agree` applies it. A program
 *   without `float` is in the *exact* class.
 * - `structure` (#1537): the program is compared by the structure relation, `structureAgree`
 *   (`lib/structure.ts`), in place of byte for byte: a line that is a value in `show`'s syntax on both
 *   sides is read into a tree, the elements of each `Dict`, `IdDict` and `Set` are put in one order,
 *   and the trees are compared, floats by their bits; every other line stays byte for byte. It is for
 *   a result whose printed order is in ADR 0008's Any class. Like `float` it is a relation between the
 *   two sides, applied by `agree`. It has no tolerance, so it doesn't go with `float`: a program is one
 *   or the other.
 *
 * A header names all of a program's modes: it replaces its folder's default.
 *
 * What no tolerance absorbs (Julia's interpreter against compiled code, which Verne follows) is listed
 * in `tests/conformance/profile_differences.txt`, each entry with its reason; `agree` applies the
 * entries that name the program.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { dump, readValue, structureAgreeBytes } from "../lib/structure.ts";
import { ROOT } from "../lib/toolkit.ts";
import { writeOut } from "../lib/output.ts";

export const MODES = ["exact", "paths", "frames", "worlds", "gensyms", "addresses", "merged", "float", "structure", "untraced"] as const;
export type Mode = (typeof MODES)[number];

/** A header that can't be read, or a mode list that isn't one. */
export class BadModes extends Error {}

/** The modes of a list such as `paths frames` or `paths, frames`, checked. */
export function parseModes(text: string): Mode[] {
  const words = text.split(/[\s,]+/).filter((w) => w !== "");
  if (words.length === 0) throw new BadModes("no mode named");
  const modes: Mode[] = [];
  for (const w of words) {
    if (!(MODES as readonly string[]).includes(w)) throw new BadModes(`no mode \`${w}\`: the modes are ${MODES.join(", ")}`);
    if (modes.includes(w as Mode)) throw new BadModes(`\`${w}\` named twice`);
    modes.push(w as Mode);
  }
  if (modes.includes("exact") && modes.length > 1) throw new BadModes("`exact` goes alone");
  if (modes.includes("untraced") && !modes.includes("frames")) throw new BadModes("`untraced` goes with `frames`: it says Verne writes none of the frames that mode keeps");
  if (modes.includes("float") && modes.includes("structure")) throw new BadModes("`float` and `structure` don't go together: `structure` compares floats by their bits");
  return modes;
}

const HEADER = /^#\s*compare:(.*)$/;

/**
 * The modes a program's header names, or null if it has none. The header is a line `# compare: …`
 * among the comments and blank lines before the first line of code; a `# compare:` line after code is
 * refused, as a header in the wrong place.
 */
export function headerModes(source: string): Mode[] | null {
  let found: Mode[] | null = null;
  let code = false;
  for (const [i, line] of source.split("\n").entries()) {
    const m = HEADER.exec(line.trimEnd());
    if (m) {
      if (code) throw new BadModes(`line ${i + 1}: a \`# compare:\` header after the first line of code`);
      if (found) throw new BadModes(`line ${i + 1}: a second \`# compare:\` header`);
      found = parseModes(m[1] ?? "");
    } else if (line.trim() !== "" && !line.startsWith("#")) {
      code = true;
    }
  }
  return found;
}

/** Each folder's default modes, from `tests/conformance/compare_defaults.txt`, by its path from the root. */
export function folderDefaults(text?: string): Map<string, Mode[]> {
  const out = new Map<string, Mode[]>();
  const body = text ?? readFileSync(join(ROOT, "tests", "conformance", "compare_defaults.txt"), "utf8");
  for (const raw of body.split("\n")) {
    const line = raw.replace(/#.*/, "").trim();
    if (line === "") continue;
    const [folder, ...rest] = line.split(/\s+/);
    out.set(join("tests", "conformance", folder ?? ""), parseModes(rest.join(" ")));
  }
  return out;
}

/** A program's name from the root, for messages. */
export const shown = (file: string) => (file.startsWith(ROOT + "/") ? file.slice(ROOT.length + 1) : file);

/**
 * A program's modes: its header's; else its folder's default, if it is in a conformance folder; else
 * `fallback` (`exact` unless a caller names another, as compare_julia.sh does for its ad hoc files).
 */
export function modesOf(file: string, fallback: Mode[] = ["exact"], defaults = folderDefaults()): Mode[] {
  let header: Mode[] | null;
  try {
    header = headerModes(readFileSync(file, "utf8"));
  } catch (e) {
    throw e instanceof BadModes ? new BadModes(`${shown(file)}: ${e.message}`) : e;
  }
  if (header) return header;
  const abs = file.startsWith("/") ? file : join(process.cwd(), file);
  const folder = dirname(abs).startsWith(ROOT + "/") ? dirname(abs).slice(ROOT.length + 1) : null;
  return (folder !== null && defaults.get(folder)) || fallback;
}

/** Where the program was run from: the path Julia and Verne name it by, and the home directory. */
export type Place = { path: string; home: string };

/**
 * Output, as bytes in a `latin1` string (each byte one character, so that no byte is lost), with the
 * normalisations of `modes`. `merged` here means the text is the merged stream: it is cut before its
 * first `ERROR: `.
 */
export function normalize(text: string, modes: Mode[], place: Place): string {
  let out = text;
  if (modes.includes("merged")) out = cutAtError(out);
  if (modes.includes("paths")) out = writePaths(out, place);
  if (modes.includes("frames")) out = userFrames(out, place);
  if (modes.includes("worlds")) out = renameWorlds(out);
  if (modes.includes("gensyms")) out = renameGensyms(out);
  if (modes.includes("addresses")) out = renameAddresses(out);
  return out;
}

const bytes = (s: string) => Buffer.from(s, "utf8").toString("latin1");

/** `paths`: the program's path written `FILE`, in full and with `~` for the home directory. */
export function writePaths(text: string, { path, home }: Place): string {
  let out = text.split(bytes(path)).join("FILE");
  if (home !== "" && path.startsWith(home.replace(/\/$/, "") + "/")) {
    out = out.split(bytes("~" + path.slice(home.replace(/\/$/, "").length))).join("FILE");
  }
  return out;
}

const FRAME = /^[ \x80-\xff]*\[\d+\] (.*)$/;
const LOCATION = /^[ \x80-\xff]*@ (?:(\S+) )?(\S+?)(?: \[inlined\])?$/;
const FOLD_END = /^[ \x80-\xff]*repeated \d+ times$/;

/**
 * `frames`: each `Stacktrace:` block reduced to the user's frames, those in the program's own file
 * (`FILE` once `paths` has run, else its path, in full or with `~`). See the mode's text above. A
 * line of a block that is no part of a frame or a fold is kept as it is, so that a trace this can't
 * read shows up as a difference.
 */
export function userFrames(text: string, { path, home }: Place): string {
  const own = new Set(["FILE", bytes(path)]);
  const base = home.replace(/\/$/, "");
  if (home !== "" && path.startsWith(base + "/")) own.add(bytes("~" + path.slice(base.length)));
  const out: string[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (lines[i] !== "Stacktrace:") {
      out.push(lines[i] as string);
      continue;
    }
    const block: string[] = [];
    let n = 0;
    let folded = 0; // the user frames kept since the open fold began
    let inFold = false;
    let j = i + 1;
    for (; j < lines.length && !(lines[j] as string).startsWith("in expression starting at "); j++) {
      const line = lines[j] as string;
      const frame = FRAME.exec(line);
      const where = frame ? LOCATION.exec(lines[j + 1] ?? "") : null;
      if (frame && where) {
        // A frame's lines inside a fold start with a box character, which is not ASCII.
        const boxed = /^ ?[\x80-\xff]/.test(line);
        if (boxed && !inFold) [inFold, folded] = [true, 0];
        const file = (where[2] as string).replace(/(:\d+)+$/, "");
        // A multi-file program's own files are under its directory, written `DIR/` (#2355): kept as they are.
        const inDir = file.startsWith("DIR/");
        if (own.has(file) || inDir) {
          n++;
          if (inFold) folded++;
          block.push(` [${n}] ${frame[1]}`, `   @ ${where[1] === undefined ? "" : `${where[1]} `}${inDir ? file : "FILE"}${(where[2] as string).slice(file.length)}`);
        }
        j++;
      } else if (FOLD_END.test(line)) {
        if (folded > 0) block.push(" (repeated)");
        [inFold, folded] = [false, 0];
      } else if (line !== "") {
        block.push(line);
      }
    }
    if (block.length > 0) out.push("Stacktrace:", ...block);
    i = j - 1;
  }
  return out.join("\n");
}

/** Each `Stacktrace:` block cut whole, to the line before `in expression starting at` (or the end): what `untraced` does to an expectation. */
export function cutFrames(text: string): string {
  const kept: string[] = [];
  let cutting = false;
  for (const line of text.split("\n")) {
    if (!cutting && line === "Stacktrace:") cutting = true;
    if (cutting && line.startsWith("in expression starting at ")) cutting = false;
    if (!cutting) kept.push(line);
  }
  return kept.join("\n");
}

/**
 * The merged stream before its first `ERROR: `: at the start of a line, or after output that didn't end
 * its line, as Julia's report follows a `print(1)` on the same line.
 */
export function cutAtError(text: string): string {
  const at = text.indexOf("ERROR: ");
  return at < 0 ? text : text.slice(0, at);
}

/** Each distinct number that `pattern`'s groups `n` match, renamed by its order of first appearance. */
function renameInOrder(text: string, pattern: RegExp, rename: (match: string, number: (n: string) => string) => string): string {
  const seen = new Map<string, number>();
  const number = (n: string) => {
    if (!seen.has(n)) seen.set(n, seen.size + 1);
    return String(seen.get(n));
  };
  return text.replace(pattern, (m) => rename(m, number));
}

/** `worlds`: `@world(NAME, a:b)`'s numbers renamed in order of first appearance (#956). */
export function renameWorlds(text: string): string {
  return renameInOrder(text, /@world\((.*?), (\d+):(\d+)\)/g, (m, number) =>
    m.replace(/, (\d+):(\d+)\)$/, (_, a: string, b: string) => `, ${number(a)}:${number(b)})`));
}

/** `gensyms`: `##123` and `##x#123`, not after a name, their numbers renamed in order of first appearance. */
export function renameGensyms(text: string): string {
  return renameInOrder(text, /(?<![A-Za-z0-9_!\x80-\xff])##(?:[A-Za-z0-9_!\x80-\xff]*#)?\d+/g, (m, number) =>
    m.replace(/\d+$/, (n) => number(n)));
}

/** `addresses`: 16-digit hex numbers renamed in order of first appearance, as `0x` and 16 hex digits. */
export function renameAddresses(text: string): string {
  return renameInOrder(text, /\b0x[0-9a-f]{16}\b/g, (m, number) => "0x" + Number(number(m)).toString(16).padStart(16, "0"));
}

/**
 * The float relation's tolerance: two floats of one type agree when at most this many floats of that
 * type lie between them and the larger, counting the larger (their bit patterns, as unsigned integers,
 * differ by at most this). ULPs rather than a relative bound, because Julia's `show` writes the shortest
 * decimal that reads back as the float, so the text names the float exactly and its distance is an
 * integer, the same in every implementation (TypeScript here, Rattle's `run_check`), with no float
 * arithmetic and no choice near zero or among subnormals; and because what the relation is for, a
 * `muladd` fused or not, or a reduction's order, moves a result by a few roundings, while a wrong
 * algorithm or constant moves it by far more (docs/design/fidelity.md, "Comparing output").
 */
export const FLOAT_ULPS = 4n;

/** A float as `show` writes it: its text's span, its type's width, and its value. */
export type FloatToken = { start: number; end: number; width: 16 | 32 | 64; value: "nan" | "inf" | bigint };

/**
 * The floats in a text, as Julia's `show` writes them: `D.D`, `D.DeX` (Float64), `D.DfX` (Float32), and
 * `Inf`, `NaN` with an optional `32` or `16`. Not after a letter, digit, `_` or `.`, and not before a
 * letter, digit, `_` or `.` and a digit, so that names, integers and dotted versions aren't read as
 * floats. A sign is text, compared byte for byte. A Float16 prints as `Float16(2.5)`: its number is read
 * as a Float64, which is stricter than its own type.
 */
const FLOAT = /(?<![A-Za-z0-9_.])(?:(\d+\.\d+)(?:([ef])(-?\d+))?|(Inf|NaN)(32|16)?)(?![A-Za-z0-9_]|\.\d)/g;

/** The unsigned bit pattern of `x` rounded to a float of `width` bits (32 or 64). */
function floatBits(x: number, width: 32 | 64): bigint {
  const view = new DataView(new ArrayBuffer(8));
  if (width === 32) {
    view.setFloat32(0, Math.fround(x));
    return BigInt(view.getUint32(0));
  }
  view.setFloat64(0, x);
  return view.getBigUint64(0);
}

export function floatTokens(text: string): FloatToken[] {
  const out: FloatToken[] = [];
  for (const m of text.matchAll(FLOAT)) {
    const start = m.index ?? 0;
    const end = start + m[0].length;
    if (m[4] !== undefined) {
      const width = m[5] === "32" ? 32 : m[5] === "16" ? 16 : 64;
      out.push({ start, end, width, value: m[4] === "NaN" ? "nan" : "inf" });
    } else {
      const width = m[2] === "f" ? 32 : 64;
      const decimal = (m[1] ?? "") + (m[3] !== undefined ? `e${m[3]}` : "");
      out.push({ start, end, width, value: floatBits(Number(decimal), width) });
    }
  }
  return out;
}

/** Whether two floats agree by the float relation, or why not. */
export function floatPairAgrees(a: FloatToken, b: FloatToken): string | null {
  if (a.width !== b.width) return `a Float${a.width} against a Float${b.width}`;
  if (a.value === "nan" || b.value === "nan") return a.value === b.value ? null : "NaN against a number";
  if (a.value === "inf" || b.value === "inf") return a.value === b.value ? null : "Inf against a finite float";
  const d = a.value > b.value ? a.value - b.value : b.value - a.value;
  return d <= FLOAT_ULPS ? null : `${d} floats apart (at most ${FLOAT_ULPS})`;
}

/**
 * The float relation (`float` mode): whether `actual` agrees with `expected`, or the first difference.
 * The texts must be the same byte for byte outside their floats, with as many floats, and each pair
 * of floats must agree (`floatPairAgrees`).
 */
export function floatsAgree(expected: string, actual: string): string | null {
  const xs = floatTokens(expected);
  const ys = floatTokens(actual);
  let i = 0;
  let j = 0;
  for (let k = 0; ; k++) {
    const x = xs[k];
    const y = ys[k];
    const textX = expected.slice(i, x ? x.start : expected.length);
    const textY = actual.slice(j, y ? y.start : actual.length);
    if (textX !== textY || (x === undefined) !== (y === undefined)) {
      let at = 0;
      while (at < textX.length && textX[at] === textY[at]) at++;
      return `the text differs at byte ${i + at}: ${JSON.stringify(expected.slice(i + at, i + at + 30))} against ${JSON.stringify(actual.slice(j + at, j + at + 30))}`;
    }
    if (x === undefined || y === undefined) return null;
    const why = floatPairAgrees(x, y);
    if (why !== null) return `${expected.slice(x.start, x.end)} against ${actual.slice(y.start, y.end)}: ${why}`;
    i = x.end;
    j = y.end;
  }
}

/**
 * A known profile difference (`tests/conformance/profile_differences.txt`): where `program` (its path
 * from the root, or `-` for none yet) has Julia's line `julia`, Verne's is `verne`, for the reason `why`.
 */
export type ProfileDifference = { program: string; julia: string; verne: string; why: string };

/** The entries of `profile_differences.txt`: `PROGRAM | JULIA | VERNE | WHY` a line, `#` comments. */
export function profileDifferences(text?: string): ProfileDifference[] {
  const body = text ?? readFileSync(join(ROOT, "tests", "conformance", "profile_differences.txt"), "utf8");
  const out: ProfileDifference[] = [];
  for (const [i, raw] of body.split("\n").entries()) {
    if (raw.trim() === "" || raw.startsWith("#")) continue;
    const fields = raw.split(" | ");
    if (fields.length < 4) throw new BadModes(`profile_differences.txt:${i + 1}: not PROGRAM | JULIA | VERNE | WHY`);
    const [program, julia, verne, ...why] = fields.map((f) => f.trim());
    const entry = { program: program ?? "", julia: julia ?? "", verne: verne ?? "", why: why.join(" | ") };
    if (Object.values(entry).some((f) => f === "")) throw new BadModes(`profile_differences.txt:${i + 1}: an empty field`);
    if (entry.julia === entry.verne) throw new BadModes(`profile_differences.txt:${i + 1}: Julia's line is Verne's`);
    out.push(entry);
  }
  return out;
}

/** `expected` with each whole line that an entry for `program` names as Julia's made Verne's. */
export function applyProfileDifferences(expected: string, program: string, entries: ProfileDifference[]): string {
  const mine = entries.filter((e) => e.program === program);
  if (mine.length === 0) return expected;
  return expected
    .split("\n")
    .map((line) => {
      const e = mine.find((e) => bytes(e.julia) === line);
      return e ? bytes(e.verne) : line;
    })
    .join("\n");
}

/**
 * Whether `actual`, a run of `program` (its path from the root), agrees with `expected`, Julia's, both
 * already normalised: the program's profile differences applied to `expected`, then byte for byte, or
 * by the float relation if `modes` has `float`, or the structure relation if it has `structure`. Null
 * if they agree, else the first difference.
 */
export function agree(expected: string, actual: string, modes: Mode[], program: string, entries = profileDifferences()): string | null {
  let want = applyProfileDifferences(expected, program, entries);
  if (modes.includes("untraced")) {
    if (actual.split("\n").includes("Stacktrace:")) return "the program is `untraced`, and the output has a stack trace: compare it `frames` without `untraced`";
    want = cutFrames(want);
  }
  if (modes.includes("float")) return floatsAgree(want, actual);
  if (modes.includes("structure")) return structureAgreeBytes(want, actual);
  if (want === actual) return null;
  let at = 0;
  while (at < want.length && want[at] === actual[at]) at++;
  return `the text differs at byte ${at}: ${JSON.stringify(want.slice(at, at + 30))} against ${JSON.stringify(actual.slice(at, at + 30))}`;
}

const USAGE = `usage: bun tools/typescript/src/compare.ts modes [--fallback MODES] FILE...
       bun tools/typescript/src/compare.ts normalize [--fallback MODES] [--as PATH] [--without MODES] [--merged] FILE
       bun tools/typescript/src/compare.ts agree [--fallback MODES] FILE EXPECTED ACTUAL
       bun tools/typescript/src/compare.ts structure-check [FILE...]
       bun tools/typescript/src/compare.ts untraced`;

/** The `untraced` programs under `root`, each with the user frames its expectation records. */
export function untraced(root: string = join(ROOT, "tests/conformance")): { program: string; frames: number }[] {
  const out: { program: string; frames: number }[] = [];
  for (const folder of readdirSync(root, { withFileTypes: true })) {
    if (!folder.isDirectory()) continue;
    for (const name of readdirSync(join(root, folder.name)).sort()) {
      if (!name.endsWith(".jl")) continue;
      const program = join(root, folder.name, name);
      let modes: Mode[];
      try {
        modes = modesOf(program);
      } catch (e) {
        if (e instanceof BadModes) continue;
        throw e;
      }
      if (!modes.includes("untraced")) continue;
      const err = program.slice(0, -3) + ".err";
      const text = existsSync(err) ? readFileSync(err).toString("latin1") : "";
      out.push({ program: `${folder.name}/${name}`, frames: text.split("\n").filter((l) => /^ \[\d+\] /.test(l)).length });
    }
  }
  return out;
}

/** The value lines the reader is held to Julia on, beside the corpus's own (`structure-check`). */
export const STRUCTURE_CASES = join(ROOT, "tests/conformance/structure_cases.txt");

/** Two recorded runs of one program whose containers Julia orders by address (`compare_testdata/README.md`). */
export const STRUCTURE_RECORDED = ["stdout", "again"].map((ext) => join(import.meta.dir, "compare_testdata", `structure_dict.${ext}`));

/** The expectations of every `structure` program under `tests/conformance`: its `.out`, `.merged` and `.err`. */
export function structureExpectations(root: string = join(ROOT, "tests/conformance")): string[] {
  const out: string[] = [];
  for (const folder of readdirSync(root, { withFileTypes: true })) {
    if (!folder.isDirectory()) continue;
    for (const name of readdirSync(join(root, folder.name)).sort()) {
      if (!name.endsWith(".jl")) continue;
      const program = join(root, folder.name, name);
      let modes: Mode[];
      try {
        modes = modesOf(program);
      } catch (e) {
        if (e instanceof BadModes) continue;
        throw e;
      }
      if (!modes.includes("structure")) continue;
      for (const ext of [".out", ".merged", ".err"]) {
        const file = program.slice(0, -3) + ext;
        if (existsSync(file)) out.push(file);
      }
    }
  }
  return out;
}

/** The reader's tree of each line of a file, as `tools/julia/structure_trees.jl` writes Julia's: `FILE:LINE`, a tab, the tree or `-`. */
export function structureTrees(file: string, text: string): string[] {
  const lines = text.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  return lines.map((line, i) => {
    const n = readValue(line);
    return `${file}:${i + 1}\t${n === null ? "-" : dump(n)}`;
  });
}

/** Julia's trees of the files' lines, by `Meta.parse`: `structure_trees.jl` under the reference Julia. */
export type JuliaTrees = (files: string[]) => string[];
const JULIA_TREES: JuliaTrees = (files) => {
  const done = spawnSync(join(ROOT, "tools/shell/julia_probe.sh"), [join(ROOT, "tools/julia/structure_trees.jl"), ...files], { encoding: "utf8", maxBuffer: 1 << 28 });
  if (done.status !== 0) throw new BadModes(`tools/julia/structure_trees.jl failed: ${done.stderr.trim()}`);
  const lines = done.stdout.split("\n");
  lines.pop();
  return lines;
};

/** The line of the cases file after which the reader must refuse each line; before it, read each. */
export const NOT_VALUES = "# Not values:";

/**
 * The reader held to Julia on `files`:
 * - `bad`: each line the reader reads as a value and Julia reads otherwise (unsound), with both trees;
 *   and, in the cases file, each line of the first part the reader refuses, and each of the second
 *   (after `NOT_VALUES`) it reads. A `#` line of the cases file is a comment, which the reader refuses.
 * - `values`: how many lines the reader read as values;
 * - `stricter`: how many it left as text that Julia reads as values.
 */
export function structureDifferences(files: string[], julia: JuliaTrees = JULIA_TREES, cases: string = STRUCTURE_CASES): { bad: string[]; values: number; stricter: number } {
  const ours = files.flatMap((f) => structureTrees(f, readFileSync(f, "utf8")));
  const theirs = julia(files);
  const bad: string[] = [];
  let [values, stricter] = [0, 0];
  if (ours.length !== theirs.length) bad.push(`the reader saw ${ours.length} lines, and Julia ${theirs.length}`);
  const rest = new Map<string, number>();
  for (const f of files) {
    if (resolve(f) !== resolve(cases)) continue;
    const lines = readFileSync(f, "utf8").split("\n");
    const at = lines.indexOf(NOT_VALUES);
    if (at < 0) bad.push(`${f}: no \`${NOT_VALUES}\` line`);
    rest.set(f, at < 0 ? lines.length : at + 1);
    lines.forEach((line, i) => {
      const read = readValue(line) !== null;
      const want = i + 1 < (rest.get(f) as number) && !line.startsWith("#");
      if (read !== want && i < lines.length - 1) bad.push(`${f}:${i + 1}: the reader ${read ? "reads" : "refuses"} a line it must ${want ? "read" : "refuse"}: ${JSON.stringify(line)}`);
    });
  }
  for (let i = 0; i < Math.min(ours.length, theirs.length); i++) {
    const [at = "?", mine = "-"] = (ours[i] as string).split("\t");
    const [theirAt = "?", julias = "-"] = (theirs[i] as string).split("\t");
    if (at !== theirAt) bad.push(`${at}: Julia's line here is ${theirAt}`);
    else if (mine !== "-" && mine !== julias) bad.push(`${at}: the reader gives ${mine}, and Julia ${julias}`);
    if (mine !== "-") values++;
    else if (julias !== "-") stricter++;
  }
  return { bad, values, stricter };
}

type Options = { fallback: Mode[]; as: string | null; without: Mode[]; merged: boolean; files: string[] };

function options(argv: string[]): Options {
  const o: Options = { fallback: ["exact"], as: null, without: [], merged: false, files: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] ?? "";
    const value = () => {
      const v = argv[++i];
      if (v === undefined) throw new BadModes(`${a} needs a value`);
      return v;
    };
    if (a === "--fallback") o.fallback = parseModes(value());
    else if (a === "--as") o.as = value();
    else if (a === "--without") o.without = parseModes(value());
    else if (a === "--merged") o.merged = true;
    else o.files.push(a);
  }
  return o;
}

export function main(argv: string[], stdin: () => Buffer = () => readFileSync(0)): number {
  const [command, ...rest] = argv;
  try {
    const o = options(rest);
    if (command === "modes" && o.files.length > 0) {
      for (const f of o.files) console.log(`${f}\t${modesOf(f, o.fallback).join(" ")}`);
      return 0;
    }
    if (command === "normalize" && o.files.length === 1) {
      const file = o.files[0] ?? "";
      let modes = modesOf(file, o.fallback);
      if (o.merged && !modes.includes("merged")) throw new BadModes(`${file} isn't \`merged\` (its modes are ${modes.join(" ")})`);
      if (!o.merged) modes = modes.filter((m) => m !== "merged");
      modes = modes.filter((m) => !o.without.includes(m));
      const place = { path: o.as ?? resolve(file), home: process.env.HOME ?? "" };
      writeOut(Buffer.from(normalize(stdin().toString("latin1"), modes, place), "latin1"));
      return 0;
    }
    if (command === "untraced" && o.files.length === 0) {
      const all = untraced();
      for (const u of all) console.log(`${u.program}\t${u.frames}`);
      const traced = all.filter((u) => u.frames > 0);
      console.log(`${all.length} untraced programs; ${traced.length} record user frames (${traced.reduce((n, u) => n + u.frames, 0)} frames) that Verne doesn't print yet (#1699)`);
      return 0;
    }
    if (command === "structure-check") {
      const files = o.files.length > 0 ? o.files : [STRUCTURE_CASES, ...STRUCTURE_RECORDED, ...structureExpectations()];
      const { bad, values, stricter } = structureDifferences(files);
      for (const b of bad) console.error(b);
      if (bad.length > 0) return 1;
      console.log(`structure-check: ${files.length} files; Julia's parser reads each of the reader's ${values} value lines as the same tree; ${stricter} lines are text to the reader and values to Julia`);
      return 0;
    }
    if (command === "agree" && o.files.length === 3) {
      const [file = "", expected = "", actual = ""] = o.files;
      const program = shown(resolve(file));
      const read = (f: string) => readFileSync(f).toString("latin1");
      const why = agree(read(expected), read(actual), modesOf(file, o.fallback), program);
      if (why === null) return 0;
      console.error(`${program}: ${why}`);
      return 1;
    }
  } catch (e) {
    if (e instanceof BadModes) {
      console.error(`error: ${e.message}`);
      return 2;
    }
    throw e;
  }
  console.error(USAGE);
  return 2;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
