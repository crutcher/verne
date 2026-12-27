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
 * comments. The generated text is the blocks' code alone (`codeOf`): pins and comments outside blocks
 * are left out, so that it stays under Rattle's limit of 10,000 bytes for a constant a spec names.
 *
 * Rattle has no `include_bytes!`, so the generated file holds the bytes as a constant array, as
 * `eval/src/base_methods.rt` holds rc1's tables. `generated.ts --check` keeps it current.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT } from "../lib/toolkit.ts";
import { cratePath } from "../lib/crate_dirs.ts";

export const SOURCE_DIR = `${cratePath("lower")}/prelude/base`;
export const OUTPUT = `${cratePath("lower")}/src/prelude_text.rt`;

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

/**
 * The code of one file's text: its blocks' lines, each line ending in a newline, in order, with the pins,
 * the comments before the first pin and the blank lines between blocks left out (#2065): Julia ignores
 * them, and the generated constant is an array of at most 10,000 bytes that a spec can name.
 */
export function codeOf(file: string, text: string): string {
  return blocks(file, text).blocks.map((b) => b.lines.map((l) => `${l}\n`).join("")).join("");
}

/** The prelude's text: its files' code (`codeOf`), one after another, in order. */
export function preludeBytes(root: string = ROOT): Uint8Array {
  const parts = sourceFiles(root).map((f) => Buffer.from(codeOf(f, readFileSync(join(root, f), "utf8")), "utf8"));
  return new Uint8Array(Buffer.concat(parts));
}

/** The generated Rattle file holding the prelude's bytes. */
export function rattleFile(bytes: Uint8Array, files: string[]): string {
  const head = [
    "//! The small prelude's text (#2065): Base's methods as Julia source, run as Base's before a program",
    "//! (`lower::base_source::run_base`). The code of the pinned blocks of, in order:",
    ...files.map((f) => `//! - \`${f}\``),
    "//!",
    "//! Generated by tools/typescript/src/prelude.ts from those files: don't edit it by hand.",
    "",
    "/// The prelude's bytes.",
  ];
  return `${head.join("\n")}\npub const PRELUDE: [u8; ${bytes.length}] = [${Array.from(bytes).join(", ")}];\n`;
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
