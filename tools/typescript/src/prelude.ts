#!/usr/bin/env bun
/**
 * The small prelude (#2065): Base's methods given as Julia source, which the command line runs as Base's
 * before a program's first statement (`lower::base_source::run_base`).
 *
 *     bun tools/typescript/src/prelude.ts           write crates/verne/lower/src/prelude_text.rt,
 *                                                   lower/specs/PreludeText.antt, lower/proofs/PreludeText.antt
 *                                                   and cli/src/prelude_pins.rt
 *                                                   from the source files, in order
 *     bun tools/typescript/src/prelude.ts --check   check each pinned block against the reference Julia's
 *                                                   own base/ files and check the file boundaries
 *
 * The source is `crates/verne/lower/prelude/base/*.jl`, read in path order. Each block of text there is
 * preceded by a pin, a comment line `#@ base/FILE.jl:A-B`, and is lines A to B of rc1's `base/FILE.jl`,
 * byte for byte (`--check`). Only trig.jl is specialized before embedding (#4031). A block ends at the next pin
 * or at the end of its file, its trailing blank lines left out. Lines before a file's first pin are
 * comments, and Julia ignores them.
 *
 * Rattle has no `include_bytes!`, so the generated file holds the bytes as constant arrays, as
 * `eval/src/base_methods.rt` holds rc1's tables: one for each file, since a constant that a spec names may
 * not exceed 10,000 bytes (#2988), and `prelude()`, their concatenation, whose spec and proof
 * (`lower/specs/PreludeText.antt`, `lower/proofs/PreludeText.antt`) are generated too. `file_text` gives
 * each file's bytes and `file_start` gives their first byte's offset in the joined text (#4030). A file's pins must
 * all name one rc1 file, which `file_name` gives by the file's index; a file that grows past the limit is
 * split into pieces (`boot_2.jl`) whose pins name the same rc1 file. Beside them stand the pins, by which a
 * report shows a method of Base's source at rc1's file and line (#2911, `cli::places`), each naming its
 * file by that index. `generated.ts --check` keeps them current.
 *
 * Base's whole files (#4424) are the pieces of one generated file, `lower/prelude/files.jl`
 * (`base_files.ts --write`): a line `#@@ 001_essentials.jl` opens each, and the piece is the text from the next
 * line to the next such line. A piece counts as a file of its own, `prelude/files/001_essentials.jl`. They stand in
 * one file so that two branches that both renew it never conflict in which pieces there are (#3390).
 *
 * Base's submodules (#3152): the files of `lower/prelude/Sys/` run in `Base.Sys`, after Base's, as rc1's
 * `Base.jl:149` runs `osinfo.jl` there (`Core.eval(Sys, :(include("osinfo.jl")))`). They come after Base's
 * files in the text, from `SYS_FROM` on, and their constants are `SYS_`'s (`SYS_OSINFO_JL`).
 *
 * An `expanded` pin, `#@ base/FILE.jl:A-B expanded`, is rc1's lines A to B as rc1 expands them on the
 * reference platform, where Verne can't run their text yet (an `@eval` loop, M12): each line of the block is
 * `NAME() = VALUE`, and `--check` asks the reference Julia that the module's `NAME()` is `VALUE` and that its
 * method of no arguments is defined in FILE at a line from A to B.
 *
 * A `made` pin, `#@ base/FILE.jl:A-B made L` (`made L in Math` in `Base.Math`), is one definition that the `@eval`
 * statement of those lines makes, whose methods are at line L (#4424): `--check` asks `tools/julia/base_loops.jl`, which
 * runs the statement under the reference, that it makes a definition of just this text there.
 *
 * An `equal` pin, `#@ base/FILE.jl:A-B equal`, is rc2's lines A to B said by equations, where the machine holds
 * what they define as a value of its own (Base's `:`, #4424): each line of the block is `const LEFT = RIGHT` or
 * `LEFT = RIGHT`, and `--check` asks the reference Julia that `LEFT === RIGHT` in Base.
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { referenceJulia, ROOT } from "../lib/toolkit.ts";
import { cratePath } from "../lib/crate_dirs.ts";
import { specializeTrig, TRIG_KERNELS } from "./prelude_trig.ts";

export const SOURCE_DIR = `${cratePath("lower")}/prelude/base`;
/** Base's files, as much of each as Verne takes (#4424), after `base/`'s: `base_files.ts --write` writes them, as the
 * pieces of this one file. */
export const FILES = `${cratePath("lower")}/prelude/files.jl`;
/** Where its pieces would stand as files of their own, which their names say. */
export const FILES_DIR = `${cratePath("lower")}/prelude/files`;
/** The files run in `Base.Sys` (#3152), after Base's. */
export const SYS_DIR = `${cratePath("lower")}/prelude/Sys`;
export const OUTPUT = `${cratePath("lower")}/src/prelude_text.rt`;
export const PINS_OUTPUT = `${cratePath("cli")}/src/prelude_pins.rt`;
export const SPEC_OUTPUT = `${cratePath("lower")}/specs/PreludeText.antt`;
export const PROOF_OUTPUT = `${cratePath("lower")}/proofs/PreludeText.antt`;

/** A pinned block: where it stands in the prelude, the rc1 file and lines it claims, and its text. */
export type Block = { file: string; line: number; rc1: string; from: number; to: number; lines: string[]; expanded: boolean; equal: boolean; made?: { line: number; module: string } };

const PIN = /^#@ (base\/[A-Za-z0-9_/]+\.jl):(\d+)-(\d+)(?: (expanded|equal)| made (\d+)(?: in ([A-Za-z.]+))?)?$/;

/** The `.jl` files of one directory of the prelude, in path order; none if it doesn't exist. */
function filesIn(root: string, dir: string): string[] {
  let names: string[];
  try {
    names = readdirSync(join(root, dir));
  } catch {
    return [];
  }
  return names.filter((f) => f.endsWith(".jl")).sort().map((f) => `${dir}/${f}`);
}

/** A source of the prelude: the path that names it, its text, and where the text stands: in `file`, after `skipped` lines. */
export type Source = { path: string; text: string; file: string; skipped: number };

const PIECE = /^#@@ ([A-Za-z0-9_]+\.jl)$/;

/** The pieces of `files.jl`: each one's name, its text, and how many lines stand before it. */
export function piecesOf(text: string): { name: string; text: string; skipped: number }[] {
  const out: { name: string; text: string; skipped: number }[] = [];
  const lines = text.split("\n");
  const starts = lines.flatMap((l, i) => (l.startsWith("#@@") ? [i] : []));
  starts.forEach((at, k) => {
    const name = PIECE.exec(lines[at]!)?.[1];
    if (name === undefined) throw new Error(`${FILES}:${at + 1}: a piece opens with \`#@@ NAME.jl\`, not \`${lines[at]}\``);
    const next = starts[k + 1];
    out.push({ name, text: lines.slice(at + 1, next).join("\n") + (next === undefined ? "" : "\n"), skipped: at + 1 });
  });
  return out;
}

/** `files.jl` made of its pieces: `piecesOf` gives them back. */
export function joinPieces(pieces: { name: string; text: string }[]): string {
  return `# Base's files (#4424), one piece after another, each after the line that names it. Generated: don't edit it, and don't
# merge it by hand. \`bun tools/typescript/src/renew.ts\` writes it again; see README.md.
${pieces.map((p) => `#@@ ${p.name}\n${p.text}`).join("")}`;
}

/** The prelude's sources, in the order they are run: Base's, then `Base.Sys`'s. */
export function sources(root: string = ROOT): Source[] {
  const own = (path: string): Source => ({ path, text: readFileSync(join(root, path), "utf8"), file: path, skipped: 0 });
  const whole = existsSync(join(root, FILES)) ? piecesOf(readFileSync(join(root, FILES), "utf8")) : [];
  return [
    ...filesIn(root, SOURCE_DIR).map(own),
    ...whole.map((p) => ({ path: `${FILES_DIR}/${p.name}`, text: p.text, file: FILES, skipped: p.skipped })),
    ...filesIn(root, SYS_DIR).map(own),
  ];
}

/** The pinned blocks of a source, placed where its text stands. */
export const blocksIn = (s: Source) => blocks(s.file, s.text, s.skipped);

/** Whether a source file runs in `Base.Sys`. */
export function inSys(path: string): boolean {
  return path.startsWith(`${SYS_DIR}/`);
}

/** The pinned blocks of one file's text, which starts after `skipped` lines of it, and any line that looks like a pin but
 * isn't one. */
export function blocks(file: string, text: string, skipped = 0): { blocks: Block[]; problems: string[] } {
  const out: Block[] = [];
  const problems: string[] = [];
  const lines = text.split("\n");
  if (lines.at(-1) === "") lines.pop();
  let cur: Block | null = null;
  const close = () => {
    if (cur === null) return;
    while (cur.lines.length > 0 && cur.lines.at(-1)!.trim() === "") cur.lines.pop();
    out.push(cur);
    cur = null;
  };
  lines.forEach((l, k) => {
    const i = skipped + k;
    if (l.startsWith("#@")) {
      close();
      const m = PIN.exec(l);
      if (m === null) {
        problems.push(`${file}:${i + 1}: a pin is \`#@ base/FILE.jl:A-B\`, or that and \`expanded\`, \`equal\` or \`made L\`, not \`${l}\``);
        return;
      }
      const from = Number(m[2]);
      const to = Number(m[3]);
      if (from < 1 || to < from) problems.push(`${file}:${i + 1}: the lines ${from}-${to} are no range`);
      cur = { file, line: i + 1, rc1: m[1]!, from, to, lines: [], expanded: m[4] === "expanded", equal: m[4] === "equal", ...(m[5] === undefined ? {} : { made: { line: Number(m[5]), module: m[6] ?? "" } }) };
    } else if (cur !== null) {
      cur.lines.push(l);
    }
  });
  close();
  return { blocks: out, problems };
}

/** How a block differs from rc1's lines, or null where it is theirs byte for byte. */
export function differs(b: Block, rc1Text: string): string | null {
  const want = rc1Text.split("\n").slice(b.from - 1, b.to);
  if (want.length !== b.to - b.from + 1) return `${b.file}:${b.line}: ${b.rc1} has no lines ${b.from}-${b.to}`;
  for (let i = 0; i < Math.max(want.length, b.lines.length); i++) {
    if (want[i] !== b.lines[i]) {
      return `${b.file}:${b.line + 1 + i}: differs from ${b.rc1}:${b.from + i}\n  prelude: ${JSON.stringify(b.lines[i] ?? null)}\n  rc1:     ${JSON.stringify(want[i] ?? null)}`;
    }
  }
  return null;
}

/** One line of an `expanded` block: the module it is run in, the name of a method of no arguments, and the
 * value it returns, as written. */
export type Expansion = { at: string; module: string; name: string; value: string; file: string; from: number; to: number };

const EXPANDED = /^([A-Za-z_][A-Za-z0-9_!]*)\(\) = (.+)$/;

/** An `expanded` block's lines, each `NAME() = VALUE`, and any line that isn't one. */
export function expansions(b: Block): { lines: Expansion[]; problems: string[] } {
  const lines: Expansion[] = [];
  const problems: string[] = [];
  const module = inSys(b.file) ? "Base.Sys" : "Base";
  const file = b.rc1.slice("base/".length);
  b.lines.forEach((l, i) => {
    const m = EXPANDED.exec(l);
    if (m === null) {
      problems.push(`${b.file}:${b.line + 1 + i}: a line of an expanded block is \`NAME() = VALUE\`, not \`${l}\``);
      return;
    }
    lines.push({ at: `${b.file}:${b.line + 1 + i}`, module, name: m[1]!, value: m[2]!, file, from: b.from, to: b.to });
  });
  if (b.lines.length === 0) problems.push(`${b.file}:${b.line}: an expanded block with no lines`);
  return { lines, problems };
}

/** The Julia program that checks expansions against the reference Julia: a line for each that is wrong. */
export function expansionScript(es: Expansion[]): string {
  const rows = es.map((e) => `(${e.module}, :${e.name}, ${JSON.stringify(e.value)}, ${JSON.stringify(e.file)}, ${e.from}, ${e.to}, ${JSON.stringify(e.at)})`);
  return [
    `for (m, n, v, f, a, b, at) in Any[${rows.join(", ")}]`,
    "    fn = getfield(m, n)",
    "    got = repr(fn())",
    "    ms = collect(methods(fn, ()))",
    "    w = length(ms) == 1 ? (basename(String(ms[1].file)), Int(ms[1].line)) : (\"\", 0)",
    "    if got != v || w[1] != f || !(a <= w[2] <= b)",
    "        println(at, \": rc1's \", m, \".\", n, \"() is \", got, \", defined at \", w[1], \":\", w[2], \"; the block says \", v, \" at \", f, \":\", a, \"-\", b)",
    "    end",
    "end",
  ].join("\n");
}

/** One line of an `equal` block: an equation that holds in Base, `const` or not. */
export type Equation = { at: string; left: string; right: string };

/** An `equal` block's lines, each `const LEFT = RIGHT` or `LEFT = RIGHT`, and any line that isn't one. */
export function equations(b: Block): { lines: Equation[]; problems: string[] } {
  const lines: Equation[] = [];
  const problems: string[] = [];
  b.lines.forEach((l, i) => {
    const m = /^(?:const )?([A-Za-z_][A-Za-z0-9_!]*(?:\(\))?) = (.+)$/.exec(l);
    if (m === null) problems.push(`${b.file}:${b.line + 1 + i}: a line of an equal block is \`const LEFT = RIGHT\` or \`LEFT = RIGHT\`, not \`${l}\``);
    else lines.push({ at: `${b.file}:${b.line + 1 + i}`, left: m[1]!, right: m[2]! });
  });
  if (b.lines.length === 0) problems.push(`${b.file}:${b.line}: an equal block with no lines`);
  return { lines, problems };
}

/** The Julia program that checks equations against the reference Julia: a line for each that doesn't hold. */
export function equationScript(es: Equation[]): string {
  return [
    `for (l, r, at) in Any[${es.map((e) => `(${[e.left, e.right, e.at].map((s) => JSON.stringify(s)).join(", ")})`).join(", ")}]`,
    "    if Core.eval(Base, Meta.parse(l)) !== Core.eval(Base, Meta.parse(r))",
    "        println(at, \": rc2's \", l, \" isn't \", r)",
    "    end",
    "end",
  ].join("\n");
}

/** The `made` blocks that the reference's statements don't make (#4424), one line for each. */
function notMade(bs: Block[]): string[] {
  if (bs.length === 0) return [];
  const where = (b: Block) => [b.rc1.slice("base/".length), b.from, b.to].join("\t");
  const dir = mkdtempSync(join(tmpdir(), "prelude-"));
  try {
    writeFileSync(join(dir, "loops"), [...new Set(bs.map((b) => `${where(b)}\t${b.made!.module}`))].join("\n") + "\n");
    const r = spawnSync(join(ROOT, "tools/shell/julia_probe.sh"), [join(ROOT, "tools/julia/base_loops.jl"), join(dir, "loops")], { encoding: "utf8", maxBuffer: 1 << 28 });
    if (r.status !== 0) return [`base_loops.jl failed:\n${r.stderr}`];
    const made = new Set(r.stdout.trimEnd().split("\n").map((l) => { const c = l.split("\t"); return [...c.slice(0, 4), c[6]].join("\t"); }));
    return bs.filter((b) => !made.has([where(b), b.made!.line, Buffer.from(b.lines.join("\n")).toString("hex")].join("\t")))
      .map((b) => `${b.file}:${b.line}: the statement at ${b.rc1}:${b.from}-${b.to} makes no such definition at line ${b.made!.line}`);
  } finally {
    rmSync(dir, { recursive: true });
  }
}

/** The most bytes one file's constant may hold: a constant that a spec names may not exceed 10,000 bytes. */
export const MAX_FILE_BYTES = 10_000;

/** One source file of the prelude, as the generated files hold it: its path, its constant's name, the rc1 file
 * its pins name (after `base/`), and its bytes. */
export type Part = { path: string; constant: string; rc1: string; bytes: Uint8Array };

/** The constant that holds a source file's bytes: `some.jl` → `SOME_JL`, `Sys/osinfo.jl` → `SYS_OSINFO_JL`. */
export function constantOf(path: string): string {
  const base = path.slice(path.lastIndexOf("/") + 1);
  return (inSys(path) ? "SYS_" : path.startsWith(`${FILES_DIR}/`) ? "F" : "") + base.replace(/[^A-Za-z0-9]/g, "_").toUpperCase();
}

/** Where `Base.Sys`'s files start in the prelude's text: the bytes of Base's files. */
export function sysFrom(parts: Part[]): number {
  return parts.filter((p) => !inSys(p.path)).reduce((n, p) => n + p.bytes.length, 0);
}

/** The zero-based byte offset of each part and the length of the joined text. */
export function fileLayout(parts: readonly { bytes: Uint8Array }[]): { starts: number[]; length: number } {
  let length = 0;
  const starts = parts.map((part) => {
    const start = length;
    length += part.bytes.length;
    return start;
  });
  return { starts, length };
}

/** The prelude's parts, in order, and what is wrong with them: a file over `MAX_FILE_BYTES` (split it into
 * pieces, `boot_2.jl` beside `boot.jl`, whose pins name the same rc1 file), or one whose pins name more than
 * one rc1 file. A file with no pin names the rc1 file of its own name. */
export function partsOf(root: string = ROOT): { parts: Part[]; problems: string[] } {
  const parts: Part[] = [];
  const problems: string[] = [];
  if (filesIn(root, FILES_DIR).length > 0) problems.push(`${FILES_DIR}/: its files are pieces of ${FILES} now, which renew.ts settles`);
  for (const { path, text } of sources(root)) {
    const bytes = new TextEncoder().encode(path === `${SOURCE_DIR}/trig.jl` ? specializeTrig(text, root) : text);
    const names = new Set(blocks(path, Buffer.from(bytes).toString("utf8")).blocks.map((b) => b.rc1.slice("base/".length)));
    if (names.size > 1) problems.push(`${path}: its pins name more than one rc1 file (${[...names].join(", ")}); give each its own file`);
    if (bytes.length > MAX_FILE_BYTES) {
      problems.push(`${path}: ${bytes.length} bytes, over the ${MAX_FILE_BYTES} a constant that a spec names may hold; split it into pieces (\`NAME_2.jl\`) whose pins name the same rc1 file`);
    }
    const rc1 = names.size === 0 ? path.slice(path.lastIndexOf("/") + 1) : [...names][0]!;
    parts.push({ path, constant: constantOf(path), rc1, bytes });
  }
  return { parts, problems };
}

/** The prelude's text: its files' bytes, one after another, in order. */
export function preludeBytes(root: string = ROOT): Uint8Array {
  return new Uint8Array(Buffer.concat(partsOf(root).parts.map((p) => p.bytes)));
}

/** A pin of the prelude: where its block's text starts in the whole prelude, the index of its file among the
 * parts (whose name `file_name` gives), and the block's first line in rc1's file. */
export type Pin = { start: number; file: number; line: number };

/** The pins of the prelude's parts, in order (#2911). */
export function pinsOf(parts: { bytes: Uint8Array }[]): Pin[] {
  const out: Pin[] = [];
  let at = 0;
  parts.forEach((part, file) => {
    // One character a byte, so that a place in the text is one in the bytes.
    for (const l of Buffer.from(part.bytes).toString("latin1").split("\n")) {
      const m = PIN.exec(l);
      if (m !== null) out.push({ start: at + l.length + 1, file, line: Number(m[5] ?? m[2]) });
      at += l.length + 1;
    }
    // `split` counts a newline after the last line that isn't there.
    at -= 1;
  });
  return out;
}

/** A pin as one number, so that the table is one of integers (`Places.antt`'s `pin_start` and the rest take it apart). */
export function packed(p: Pin): bigint {
  if (p.start >= 2 ** 20 || p.file >= 2 ** 8 || p.line >= 2 ** 16) {
    throw new Error(`a pin doesn't fit its bits: ${JSON.stringify(p)}`);
  }
  return (BigInt(p.start) << 24n) | (BigInt(p.file) << 16n) | BigInt(p.line);
}

/** A list of terms as AnTT writes their concatenation, nested from the left as the code appends. */
function appended(terms: string[]): string {
  return terms.reduce((acc, t) => `(${acc} ++ ${t})`, "[]");
}

/** A Rattle function body that selects a value by file index. */
function rattleCases(values: string[], missing: string): string[] {
  if (values.length === 0) return [`    ${missing}`];
  return [
    ...values.flatMap((value, i) => [`    ${i === 0 ? "if" : "} else if"} i == ${i} {`, `        ${value}`]),
    "    } else {",
    `        ${missing}`,
    "    }",
  ];
}

/** The generated Rattle file holding the prelude's bytes and their positions in the joined text. */
export function rattleFile(parts: Part[]): string {
  const { starts, length } = fileLayout(parts);
  const out = [
    "//! The small prelude's text (#2065): Base's methods as Julia source, run as Base's before a program",
    "//! (`lower::base_source::run_base`), a constant for each of its files (`specs/PreludeText.antt`). The",
    "//! bytes of, in order:",
    ...parts.map((p) => `//! - \`${p.path}\` (\`${p.constant}\`)`),
    "//!",
    "//! Generated by tools/typescript/src/prelude.ts from those files: don't edit it by hand.",
    "",
    "ghost { use Rattle.lower.specs.PreludeText as pt };",
    "",
  ];
  for (const p of parts) {
    out.push(`/// The bytes of \`${p.path}\`.`);
    out.push(`pub const ${p.constant}: [u8; ${p.bytes.length}] = [${Array.from(p.bytes).join(", ")}];`);
    out.push("");
  }
  out.push("/// The number of source files, in Base then Base.Sys order.");
  out.push(`pub const FILE_COUNT: u64 = ${parts.length};`);
  out.push("");
  out.push("/// The total number of bytes in `prelude()`.");
  out.push(`pub const PRELUDE_LEN: usize = ${length};`);
  out.push("");
  out.push("/// The bytes of file `i`, or empty bytes past the last file (`pt.file_text`).");
  out.push("pub fn file_text(i: u64) -> &'static [u8]");
  out.push("    ensures { result.now ≡ pt.file_text i }");
  out.push("{");
  out.push(...rattleCases(parts.map((p) => `&${p.constant}`), 'b""'));
  out.push("}");
  out.push("");
  out.push("/// The byte offset of file `i` in `prelude()`, or zero past the last file (`pt.file_start`).");
  out.push("pub fn file_start(i: u64) -> usize");
  out.push("    ensures { result ≡ pt.file_start i }");
  out.push("{");
  out.push(...rattleCases(starts.map(String), "0"));
  out.push("}");
  out.push("");
  out.push("/// The name under rc1's `base/` of the file the prelude's file `i` is from (`pt.file_name`).");
  out.push("pub fn file_name(i: u64) -> &'static [u8]");
  out.push("    ensures { result.now ≡ pt.file_name i }");
  out.push("{");
  out.push(...rattleCases(parts.map((p) => `b"${p.rc1}"`), 'b""'));
  out.push("}");
  out.push("");
  out.push("/// Where the files that run in `Base.Sys` start in the prelude's text (#3152): Base's files' bytes.");
  out.push(`pub const SYS_FROM: usize = ${sysFrom(parts)};`);
  out.push("");
  out.push("/// The prelude's text, its files one after another (`pt.prelude`).");
  out.push("pub fn prelude() -> Vec<u8>");
  out.push("    ensures { result ≡ pt.prelude }");
  out.push("{");
  out.push("    let mut out: Vec<u8> = Vec::new();");
  for (const p of parts) out.push(`    base::print::append(&mut out, &${p.constant});`);
  out.push("    out");
  out.push("}");
  return `${out.join("\n")}\n`;
}

/** An AnTT term that selects a value by file index. */
function specCases(values: string[], missing: string): string {
  return values.reduceRight((acc, value, i) => `cond (eqb i ${i}) (${value}) (${acc})`, missing);
}

/** The generated spec of the prelude's text, its file offsets and their rc1 names. */
export function specFile(parts: Part[]): string {
  const texts = parts.map((p) => `prelude_text-${p.constant}`);
  const imports = parts.length === 0 ? [] : [`from Rattle.lower.types use ${parts.map((p) => `prelude_text-${p.constant}`).join(", ")}`];
  return [
    "-- The small prelude's text (#2065, #2988): a constant for each of its files (`prelude_text.rt`), each under",
    "-- the 10,000 bytes a constant that a spec names may hold, and the name of the rc1 file each is from, by which",
    "-- a pin names its file (`cli/specs/Places.antt`).",
    "--",
    "-- Generated by tools/typescript/src/prelude.ts: don't edit it by hand.",
    "from Prim.Native.Nat use ℕ",
    "from native.Bool use eqb",
    "from std.Bool use cond",
    "from std.List use List, [], ◌++◌",
    "from text.TextBytes use bytes",
    ...imports,
    "",
    "-- The prelude's text: its files' bytes, one after another, in order. Shut, so that a proof never expands it.",
    "unfoldable pub prelude : List ℕ",
    `prelude = ${appended(texts)}`,
    "",
    "-- The bytes of file i, or empty bytes past the last file.",
    "abbrev pub file_text : ℕ → List ℕ",
    `file_text i = ${specCases(texts, "[]")}`,
    "",
    "-- The zero-based byte offset of file i in the joined text, or zero past the last file.",
    "abbrev pub file_start : ℕ → ℕ",
    `file_start i = ${specCases(fileLayout(parts).starts.map(String), "0")}`,
    "",
    "-- The name under rc1's `base/` of the file that the prelude's file `i` is from; none past the last.",
    "abbrev pub file_name : ℕ → List ℕ",
    `file_name i = ${specCases(parts.map((p) => `bytes "${p.rc1}"`), "[]")}`,
    "",
  ].join("\n");
}

/** Follow the lookup's tests explicitly so the tactic only proves facts about indices. */
function fileTextProof(parts: Part[]): string[] {
  const lines = [
    "pub prelude_text-file_text-returns {𝓁} : prelude_text-file_text-returns-goal {𝓁}",
    "prelude_text-file_text-returns known =",
    `  let tail${parts.length} : List ℕ = [] in`,
  ];
  for (let i = parts.length - 1; i > 0; i--) {
    lines.push(`  let tail${i} : List ℕ = cond (eqb known.args.i ${i}) prelude_text-${parts[i]!.constant} tail${i + 1} in`);
  }
  function branch(i: number, known: string, indent: string): void {
    const field = `if-i-eq${i}`;
    const way = `way${i}`;
    const choose = `ap (λ b. cond b prelude_text-${parts[i]!.constant} tail${i + 1})`;
    const value = `ap (λ a. a.now) ${way}.value-is`;
    lines.push(
      `${indent}elim ${known}.${field}.branch [`,
      `${indent}  | inl ${way} ↦`,
      `${indent}    let yes : eqb known.args.i ${i} ≡ true = grind (${way}.${field}.is) in`,
      `${indent}    ${value} ∙ sym (${choose} yes)`,
      `${indent}  | inr ${way} ↦`,
      `${indent}    let no : eqb known.args.i ${i} ≡ false = grind (${way}.${field}.is) in`,
    );
    if (i + 1 === parts.length) {
      lines.push(`${indent}    ${value} ∙ sym (${choose} no)`);
    } else {
      lines.push(`${indent}    ${value} ∙ (`);
      branch(i + 1, way, indent + "      ");
      lines.push(`${indent}    ) ∙ sym (${choose} no)`);
    }
    lines.push(`${indent}]`);
  }
  if (parts.length === 0) lines.push("  refl");
  else branch(0, "known", "  ");
  return lines;
}

/** The generated file lookup and joined text proofs. Write out each append path. A grind over the
 * growing sum of file constants ran past its step limit at thirteen files (#3152). */
export function proofFile(parts: Part[]): string {
  const suffix = (i: number) => (i === 0 ? "" : `-${i + 1}`);
  const steps: string[] = [];
  let acc = "[]";
  parts.forEach((p, i) => {
    acc = `(${acc} ++ prelude_text-${p.constant})`;
    const before = i === 0 ? "known.new-out.ensures.value" : `s${i - 1}`;
    steps.push(`  let s${i} : known.borrow-append${suffix(i)}.new ≡ ${acc} = known.append${suffix(i)}.ensures.value ∙ ap (λ o. o ++ prelude_text-${p.constant}) ${before} in`);
  });
  const last = parts.length === 0 ? "known.new-out.ensures.value" : `s${parts.length - 1}`;
  const imports = parts.length === 0 ? [] : [`from Rattle.lower.types use ${parts.map((p) => `prelude_text-${p.constant}`).join(", ")}`];
  return [
    "from RattleGenerated.Prelude use ThisTarget",
    "mod PreludeText ⦃this_target : ThisTarget⦄ where",
    "",
    "-- `prelude_text::prelude()` is the prelude's text (#2988): its files' constants appended in order.",
    "--",
    "-- Generated by tools/typescript/src/prelude.ts: don't edit it by hand.",
    "from Prim.Native.Nat use ℕ",
    "from native.Bool use eqb",
    "from std.Bool use cond, false, true",
    "from std.List use List, [], ◌++◌",
    "from std.Logic use inl, inr",
    "from std.Path use ap, refl, sym, ◌≡◌, ◌∙◌",
    "from Rattle.lower.crate.needs use prelude_text-prelude-returns-goal, prelude_text-file_text-returns-goal",
    "from Rattle.lower.specs.PreludeText use prelude",
    ...imports,
    "",
    "pub prelude_text-prelude-returns {𝓁} : prelude_text-prelude-returns-goal {𝓁}",
    "prelude_text-prelude-returns known =",
    ...steps,
    `  unfold prelude in ${last}`,
    "",
    ...fileTextProof(parts),
    "",
  ].join("\n");
}

/** The generated Rattle file holding the prelude's pins. It is in the crate that reads them, since a crate's
 * `types` has only the constants that the crate itself uses. */
export function pinsFile(parts: { bytes: Uint8Array }[]): string {
  const pins = pinsOf(parts);
  return `//! The small prelude's pins (#2911): where each block of Base's source stands in rc1's files, by which
//! \`places\` shows a method of Base's.
//!
//! Generated by tools/typescript/src/prelude.ts from the files of \`lower/prelude\`: don't edit it by hand.

/// The pins, in order, each one number, from its high bits down: where the pinned block's text starts in
/// \`lower::prelude_text::prelude()\` (20 bits), the index of its file among the prelude's, whose rc1 name
/// \`lower::prelude_text::file_name\` gives (8 bits), and the block's first line in rc1's file (16 bits).
pub const PINS: [u64; ${pins.length}] = [${pins.map(packed).join(", ")}];\n`;
}

/** The reference Julia's own base/ directory, from `julia_probe.sh --bindir`. */
function rc1Base(): string | null {
  const r = spawnSync(join(ROOT, "tools/shell/julia_probe.sh"), ["--bindir"], { encoding: "utf8" });
  if (r.status !== 0) return null;
  return join(dirname(r.stdout.trim()), "share/julia");
}

function main(args: string[]): number {
  if (args.length === 0) {
    const { parts, problems } = partsOf();
    for (const p of problems) console.error(p);
    if (problems.length > 0) return 1;
    writeFileSync(join(ROOT, OUTPUT), rattleFile(parts));
    writeFileSync(join(ROOT, SPEC_OUTPUT), specFile(parts));
    writeFileSync(join(ROOT, PROOF_OUTPUT), proofFile(parts));
    writeFileSync(join(ROOT, PINS_OUTPUT), pinsFile(parts));
    return 0;
  }
  if (args.length !== 1 || args[0] !== "--check") {
    console.error("usage: prelude.ts [--check]");
    return 2;
  }
  const share = rc1Base();
  if (share === null) {
    console.error("prelude.ts --check: the reference Julia isn't installed (tools/shell/julia_probe.sh)");
    return 2;
  }
  const { parts, problems } = partsOf();
  const expanded: Expansion[] = [];
  const equal: Equation[] = [];
  const made: Block[] = [];
  let count = 0;
  for (const got of [...sources().map(blocksIn), blocks(TRIG_KERNELS, readFileSync(join(ROOT, TRIG_KERNELS), "utf8"))]) {
    problems.push(...got.problems);
    for (const b of got.blocks) {
      count++;
      if (b.expanded) {
        const e = expansions(b);
        problems.push(...e.problems);
        expanded.push(...e.lines);
        continue;
      }
      if (b.equal) {
        const e = equations(b);
        problems.push(...e.problems);
        equal.push(...e.lines);
        continue;
      }
      if (b.made !== undefined) {
        made.push(b);
        continue;
      }
      let text: string;
      try {
        text = readFileSync(join(share, b.rc1), "utf8");
      } catch {
        problems.push(`${b.file}:${b.line}: the reference Julia has no ${b.rc1}`);
        continue;
      }
      const d = differs(b, text);
      if (d !== null) problems.push(d);
    }
  }
  problems.push(...notMade(made));
  if (problems.length === 0) {
    const checks = `include(popfirst!(ARGS))\n${expansionScript(expanded)}\n${equationScript(equal)}`;
    // A piece of `files.jl` is no file of its own, so each source's text goes to Julia as one, under its path.
    const dir = mkdtempSync(join(tmpdir(), "prelude-"));
    const given = sources().map((s) => {
      const at = join(dir, s.path);
      mkdirSync(dirname(at), { recursive: true });
      writeFileSync(at, s.text);
      return at;
    });
    const cmd = [
      join(ROOT, "tools/shell/probe.sh"), "--mem", "1G",
      join(ROOT, "tools/shell/julia_probe.sh"), "--threads=1", "-e", checks,
      join(ROOT, "tools/julia/prelude_boundaries.jl"), ...given,
    ];
    const r = spawnSync(cmd[0]!, cmd.slice(1), { encoding: "utf8" });
    rmSync(dir, { recursive: true });
    if (r.status !== 0) problems.push(`the reference Julia failed checking prelude syntax or expansions:\n${r.stderr}`);
    else problems.push(...r.stdout.split("\n").filter((l) => l.length > 0));
  }
  for (const p of problems) console.error(p);
  if (problems.length > 0) return 1;
  console.log(`prelude.ts: ${count} block${count === 1 ? "" : "s"}, ${count === 1 ? "" : "each "}Julia ${referenceJulia()}'s text; ${parts.length} files parse independently`);
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
