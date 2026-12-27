#!/usr/bin/env bun
/**
 * The small prelude (#2065): Base's methods given as Julia source, which the command line runs as Base's
 * before a program's first statement (`lower::base_source::run_base`).
 *
 *     bun tools/typescript/src/prelude.ts           write crates/verne/lower/src/prelude_text.rt from the
 *                                                   source files, in order
 *     bun tools/typescript/src/prelude.ts --check   check each pinned block against the reference Julia's
 *                                                   own base/ files (needs the reference Julia)
 *
 * The source is `crates/verne/lower/prelude/base/*.jl`, read in path order. Each block of text there is
 * preceded by a pin, a comment line `#@ base/FILE.jl:A-B`, and is lines A to B of rc1's `base/FILE.jl`,
 * byte for byte (`--check`): the prelude is rc1's text, not a transcription. A block ends at the next pin
 * or at the end of its file, its trailing blank lines left out. Lines before a file's first pin are
 * comments, and Julia ignores them.
 *
 * Rattle has no `include_bytes!`, so the generated file holds the bytes as a constant array, as
 * `eval/src/base_methods.rt` holds rc1's tables. Beside it stand the pins, by which a report shows a method of
 * Base's source at rc1's file and line (#2911, `cli::places`). `generated.ts --check` keeps it current.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "../lib/toolkit.ts";
import { cratePath } from "../lib/crate_dirs.ts";

export const SOURCE_DIR = `${cratePath("lower")}/prelude/base`;
export const OUTPUT = `${cratePath("lower")}/src/prelude_text.rt`;
export const PINS_OUTPUT = `${cratePath("cli")}/src/prelude_pins.rt`;

/** A pinned block: where it stands in the prelude, the rc1 file and lines it claims, and its text. */
export type Block = { file: string; line: number; rc1: string; from: number; to: number; lines: string[] };

const PIN = /^#@ (base\/[A-Za-z0-9_/]+\.jl):(\d+)-(\d+)$/;

/** The prelude's files, in the order they are run. */
export function sourceFiles(root: string = ROOT): string[] {
  return readdirSync(join(root, SOURCE_DIR)).filter((f) => f.endsWith(".jl")).sort().map((f) => `${SOURCE_DIR}/${f}`);
}

/** The pinned blocks of one file's text, and any line that looks like a pin but isn't one. */
export function blocks(file: string, text: string): { blocks: Block[]; problems: string[] } {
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
  lines.forEach((l, i) => {
    if (l.startsWith("#@")) {
      close();
      const m = PIN.exec(l);
      if (m === null) {
        problems.push(`${file}:${i + 1}: a pin is \`#@ base/FILE.jl:A-B\`, not \`${l}\``);
        return;
      }
      const from = Number(m[2]);
      const to = Number(m[3]);
      if (from < 1 || to < from) problems.push(`${file}:${i + 1}: the lines ${from}-${to} are no range`);
      cur = { file, line: i + 1, rc1: m[1]!, from, to, lines: [] };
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

/** The prelude's text: its files' bytes, one after another, in order. */
export function preludeBytes(root: string = ROOT): Uint8Array {
  const parts = sourceFiles(root).map((f) => readFileSync(join(root, f)));
  return new Uint8Array(Buffer.concat(parts));
}

/** A pin as the prelude's bytes hold it: where its block's text starts, where its file's name does (after
 * `base/`), that name's length, and the block's first line in that file. */
export type Pin = { start: number; file: number; len: number; line: number };

/** The pins of the prelude's bytes, in order (#2911). */
export function pinsOf(bytes: Uint8Array): Pin[] {
  const out: Pin[] = [];
  let at = 0;
  // One character a byte, so that a place in the text is one in the bytes.
  for (const l of Buffer.from(bytes).toString("latin1").split("\n")) {
    const m = PIN.exec(l);
    if (m !== null) {
      const lead = "#@ base/".length;
      out.push({ start: at + l.length + 1, file: at + lead, len: m[1]!.length - "base/".length, line: Number(m[2]) });
    }
    at += l.length + 1;
  }
  return out;
}

/** A pin as one number, so that the table is one of integers (`Places.antt`'s `pin_start` and the rest take it apart). */
export function packed(p: Pin): bigint {
  if (p.start >= 2 ** 20 || p.file >= 2 ** 20 || p.len >= 2 ** 8 || p.line >= 2 ** 16) {
    throw new Error(`a pin doesn't fit its bits: ${JSON.stringify(p)}`);
  }
  return (BigInt(p.start) << 44n) | (BigInt(p.file) << 24n) | (BigInt(p.len) << 16n) | BigInt(p.line);
}

/** The generated Rattle file holding the prelude's bytes. */
export function rattleFile(bytes: Uint8Array, files: string[]): string {
  const head = [
    "//! The small prelude's text (#2065): Base's methods as Julia source, run as Base's before a program",
    "//! (`lower::base_source::run_base`). The bytes of, in order:",
    ...files.map((f) => `//! - \`${f}\``),
    "//!",
    "//! Generated by tools/typescript/src/prelude.ts from those files: don't edit it by hand.",
    "",
    "/// The prelude's bytes.",
  ];
  return `${head.join("\n")}\npub const PRELUDE: [u8; ${bytes.length}] = [${Array.from(bytes).join(", ")}];\n`;
}

/** The generated Rattle file holding the pins of the prelude's bytes. It is in the crate that reads them, since
 * a crate's `types` has only the constants that the crate itself uses. */
export function pinsFile(bytes: Uint8Array): string {
  const pins = pinsOf(bytes);
  return `//! The small prelude's pins (#2911): where each block of Base's source stands in rc1's files, by which
//! \`places\` shows a method of Base's.
//!
//! Generated by tools/typescript/src/prelude.ts from the files of \`lower/prelude\`: don't edit it by hand.

/// The pins, in order, each one number, from its high bits down: where the pinned block's text starts in
/// \`lower::prelude_text::PRELUDE\` (20 bits), where its file's name does (\`some.jl\`, after \`base/\`; 20 bits),
/// that name's length (8 bits), and the block's first line in rc1's file (16 bits).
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
    const files = sourceFiles();
    writeFileSync(join(ROOT, OUTPUT), rattleFile(preludeBytes(), files));
    writeFileSync(join(ROOT, PINS_OUTPUT), pinsFile(preludeBytes()));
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
  const problems: string[] = [];
  let count = 0;
  for (const f of sourceFiles()) {
    const got = blocks(f, readFileSync(join(ROOT, f), "utf8"));
    problems.push(...got.problems);
    for (const b of got.blocks) {
      count++;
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
  for (const p of problems) console.error(p);
  if (problems.length > 0) return 1;
  console.log(`prelude.ts: ${count} block${count === 1 ? "" : "s"}, ${count === 1 ? "rc1's text" : "each rc1's text"}`);
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
