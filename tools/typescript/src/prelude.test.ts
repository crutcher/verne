// Tests of tools/typescript/src/prelude.ts (#2065).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/toolkit.ts";
import { blocks, codeOf, differs, pinsFile, pinsOf, preludeBytes, rattleFile, sourceFiles } from "./prelude.ts";

const RC1 = "a\nfunction f(x)\n    x\nend\nb\n";

test("a pin claims the lines below it, to the next pin or the end, its trailing blank lines left out", () => {
  const got = blocks("p.jl", "# a comment\n#@ base/x.jl:2-4\nfunction f(x)\n    x\nend\n\n#@ base/y.jl:1-1\na\n");
  expect(got.problems).toEqual([]);
  expect(got.blocks.map((b) => [b.rc1, b.from, b.to, b.line, b.lines])).toEqual([
    ["base/x.jl", 2, 4, 2, ["function f(x)", "    x", "end"]],
    ["base/y.jl", 1, 1, 7, ["a"]],
  ]);
  expect(blocks("p.jl", "#@ base/x.jl:4\n").problems).toEqual(["p.jl:1: a pin is `#@ base/FILE.jl:A-B`, not `#@ base/x.jl:4`"]);
  expect(blocks("p.jl", "#@ base/x.jl:4-2\n").problems).toEqual(["p.jl:1: the lines 4-2 are no range"]);
});

test("a block is rc1's text byte for byte, or the first difference is named", () => {
  const [b] = blocks("p.jl", "#@ base/x.jl:2-4\nfunction f(x)\n    x\nend\n").blocks;
  expect(differs(b!, RC1)).toBeNull();
  const [c] = blocks("p.jl", "#@ base/x.jl:2-4\nfunction f(x)\n  x\nend\n").blocks;
  expect(differs(c!, RC1)).toBe('p.jl:3: differs from base/x.jl:3\n  prelude: "  x"\n  rc1:     "    x"');
  const [d] = blocks("p.jl", "#@ base/x.jl:2-3\nfunction f(x)\n    x\nend\n").blocks;
  expect(differs(d!, RC1)).toBe('p.jl:4: differs from base/x.jl:4\n  prelude: "end"\n  rc1:     null');
  const [e] = blocks("p.jl", "#@ base/x.jl:5-9\nb\n").blocks;
  expect(differs(e!, RC1)).toBe("p.jl:1: base/x.jl has no lines 5-9");
});

test("the generated file holds the bytes as one constant, and names its sources", () => {
  const out = rattleFile(new Uint8Array([97, 10]), ["a.jl"]);
  expect(out).toContain("//! - `a.jl`");
  expect(out.endsWith("pub const PRELUDE: [u8; 2] = [97, 10];\n")).toBe(true);
  expect(pinsFile(new Uint8Array([97, 10])).endsWith("pub const PINS: [u64; 0] = [];\n")).toBe(true);
});

test("a pin's places are those of its bytes (#2911)", () => {
  const text = "# é\n#@ base/x.jl:2-4\nf\n#@ base/sub/y.jl:10-10\na\n";
  const bytes = new TextEncoder().encode(text);
  const at = (from: number, len: number) => new TextDecoder().decode(bytes.slice(from, from + len));
  const pins = pinsOf(bytes);
  expect(pins.map((p) => [at(p.file, p.len), at(p.start, 1), p.line])).toEqual([["x.jl", "f", 2], ["sub/y.jl", "a", 10]]);
  expect(pinsFile(bytes)).toContain(`pub const PINS: [u64; 2] = [${22n * 2n ** 44n + 13n * 2n ** 24n + 4n * 65536n + 2n}, ${47n * 2n ** 44n + 32n * 2n ** 24n + 8n * 65536n + 10n}];`);
});

test("the prelude's own pins are its blocks'", () => {
  const all = sourceFiles().flatMap((f) => blocks(f, readFileSync(join(ROOT, f), "utf8")).blocks);
  const bytes = Buffer.from(preludeBytes());
  const got = pinsOf(bytes).map((p) => [
    `base/${bytes.subarray(p.file, p.file + p.len).toString()}`,
    p.line,
    bytes.subarray(p.start, bytes.indexOf(10, p.start)).toString(),
  ]);
  expect(got).toEqual(all.map((b) => [b.rc1, b.from, b.lines[0]!]));
});

test("the generated text is the blocks under their pins: no comments outside a block, no blank lines between", () => {
  expect(codeOf("p.jl", "# a comment\n\n#@ base/x.jl:2-4\nfunction f(x)\n    # kept\n    x\nend\n\n#@ base/y.jl:1-1\na\n")).toBe(
    "#@ base/x.jl:2-4\nfunction f(x)\n    # kept\n    x\nend\n#@ base/y.jl:1-1\na\n",
  );
});
