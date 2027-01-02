// Tests of tools/typescript/src/renew.ts and lib/stored_fresh.ts: the settling of conflicts, the moving of pins to
// another Julia's lines, and the refusal of a binary that holds an older prelude.
import { expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { byteArrays, lacks, staleStored } from "../lib/stored_fresh.ts";
import { ROOT } from "../lib/toolkit.ts";
import { blocks, blocksIn, FILES, FILES_DIR, joinPieces, piecesOf, sources } from "./prelude.ts";
import { findLines, movedPin, settling } from "./renew.ts";

const stage = (n: number, path: string) => `100644 ${"0".repeat(40)} ${n}\t${path}`;

test("a generated file in conflict keeps a side, an old piece goes, and a file written by hand is left", () => {
  const unmerged = [
    stage(1, "a.rt"), stage(2, "a.rt"), stage(3, "a.rt"),
    stage(1, "b.rt"), stage(3, "b.rt"),
    stage(1, `${FILES_DIR}/001_essentials.jl`), stage(3, `${FILES_DIR}/001_essentials.jl`),
    stage(2, "src/lib.rt"), stage(3, "src/lib.rt"),
  ];
  expect(settling(unmerged, new Set(["a.rt", "b.rt"]))).toEqual({
    keep: new Map([["a.rt", "ours"], ["b.rt", "theirs"]]),
    drop: [`${FILES_DIR}/001_essentials.jl`],
    left: ["src/lib.rt"],
  });
});

test("the pieces of files.jl are joined and split without a change, and a block's line is the file's own", () => {
  const pieces = [{ name: "001_a.jl", text: "# a\n\n#@ base/a.jl:1-1\nx = 1\n" }, { name: "002_b.jl", text: "#@ base/b.jl:3-3\ny = 2\n" }];
  const text = joinPieces(pieces);
  expect(piecesOf(text).map(({ name, text }) => ({ name, text }))).toEqual(pieces);
  const second = piecesOf(text)[1]!;
  const b = blocks(FILES, second.text, second.skipped).blocks[0]!;
  expect(text.split("\n")[b.line - 1]).toBe("#@ base/b.jl:3-3");
  const whole = readFileSync(join(ROOT, FILES), "utf8");
  expect(joinPieces(piecesOf(whole))).toBe(whole);
  const lines = whole.split("\n");
  for (const s of sources().filter((s) => s.file === FILES)) for (const b of blocksIn(s).blocks) expect(lines[b.line - 1]).toStartWith("#@ ");
  expect(() => piecesOf("#@@ no name\n")).toThrow("a piece opens with");
});

test("a pin follows its text to the nearest place, and is gone where the text is", () => {
  expect(findLines(["f"], ["f", "g", "h", "f"], 3)).toBe(4);
  const [b] = blocks("x.jl", "#@ base/a.jl:2-3\nf(x) = 1\ng(x) = 2\n").blocks;
  expect(movedPin(b!, null, ["", "", "f(x) = 1", "g(x) = 2"])).toBe(3);
  expect(movedPin(b!, null, ["f(x) = 1", "", "g(x) = 2"])).toBeNull();
  expect(movedPin(b!, null, null)).toBeNull();
});

test("a binary that holds another prelude, or another process than the printer prints, is refused", () => {
  const root = mkdtempSync(join(tmpdir(), "fresh-"));
  try {
    const src = join(root, "crates/verne/lower/src");
    mkdirSync(src, { recursive: true });
    const bytes = (k: number) => Array.from({ length: 80 }, (_, i) => (i * k) % 251);
    const constant = (name: string, k: number) => `pub const ${name}: [u8; 80] = [${bytes(k).join(", ")}];\n`;
    writeFileSync(join(src, "prelude_text.rt"), constant("BOOT", 3));
    expect(byteArrays(constant("BOOT", 3))).toEqual([["BOOT", Buffer.from(bytes(3))]]);
    expect(lacks(Buffer.from([1, 2]), [["SHORT", Buffer.from([7])]])).toBeNull();
    const binary = join(root, "verne"), printer = join(root, "print");
    writeFileSync(binary, Buffer.from([0, ...bytes(5), 0]));
    expect(staleStored(binary, printer, root)).toContain("BOOT");
    writeFileSync(binary, Buffer.from([0, ...bytes(3), 9, ...bytes(5)]));
    expect(staleStored(binary, printer, root)).toBeNull();
    const prints = (k: number) => {
      writeFileSync(printer, Buffer.concat([Buffer.from(`#!/bin/sh\necho '${constant("HEAP", k).trim()}'\nexit 0\n`), Buffer.from(bytes(3))]));
      chmodSync(printer, 0o755);
    };
    prints(5);
    expect(staleStored(binary, printer, root)).toBeNull();
    prints(7);
    expect(staleStored(binary, printer, root)).toContain("HEAP");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
