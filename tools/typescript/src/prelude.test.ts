// Tests of tools/typescript/src/prelude.ts (#2065).
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "../lib/toolkit.ts";
import { blocks, blocksIn, constantOf, differs, equations, equationScript, expansions, expansionScript, fileLayout, MAX_BLOCK_BYTES, MAX_FILE_BYTES, packed, partsOf, pinsFile, pinsOf, preludeBytes, proofFile, rattleFile, SOURCE_DIR, sources, specFile, SYS_DIR, sysFrom, TABLE_SIZE } from "./prelude.ts";

const RC1 = "a\nfunction f(x)\n    x\nend\nb\n";

test("a positional block is rc2's lines for calls without keywords (#4641)", () => {
  const rc2 = "(c::C)(x...; kw...) = call(parts(c), x, kw)\ncall(fs, x, kw) = (@inline; fs[1](call(tail(fs), x, kw)))\ncall(fs::Tuple{Any}, x, kw) = fs[1](x...; kw...)\n";
  const own = "(c::C)(x...) = call(parts(c), x, ())\ncall(fs, x, kw) = (@inline; fs[1](call(tail(fs), x, kw)))\ncall(fs::Tuple{Any}, x, kw) = kw === () ? fs[1](x...) : fs[1](x...; kw...)\n";
  const [b] = blocks("p.jl", `#@ base/x.jl:1-3 positional\n${own}`).blocks;
  expect([b!.positional, b!.equal]).toEqual([true, false]);
  expect(differs(b!, rc2)).toBeNull();
  const [c] = blocks("p.jl", `#@ base/x.jl:1-3\n${own}`).blocks;
  expect(differs(c!, rc2)).toContain("p.jl:2: differs from base/x.jl:1");
  const [d] = blocks("p.jl", `#@ base/x.jl:1-3 positional\n${rc2}`).blocks;
  expect(differs(d!, rc2)).toContain("p.jl:2: differs from base/x.jl:1");
});

test("a pin claims the lines below it, to the next pin or the end, its trailing blank lines left out", () => {
  const got = blocks("p.jl", "# a comment\n#@ base/x.jl:2-4\nfunction f(x)\n    x\nend\n\n#@ base/y.jl:1-1\na\n");
  expect(got.problems).toEqual([]);
  expect(got.blocks.map((b) => [b.rc1, b.from, b.to, b.line, b.lines])).toEqual([
    ["base/x.jl", 2, 4, 2, ["function f(x)", "    x", "end"]],
    ["base/y.jl", 1, 1, 7, ["a"]],
  ]);
  expect(blocks("p.jl", "#@ base/x.jl:4\n").problems).toEqual(["p.jl:1: a pin is `#@ base/FILE.jl:A-B`, or that and `expanded`, `equal`, `positional` or `made L`, not `#@ base/x.jl:4`"]);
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

const enc = (t: string) => new TextEncoder().encode(t);
const part = (path: string, rc1: string, text: string) => ({ path, constant: constantOf(path), rc1, bytes: enc(text) });

test("the generated files hold a constant for each file, their concatenation and their rc1 names (#2988)", () => {
  const parts = [part("p/a.jl", "a.jl", "a\n"), part("p/b_2.jl", "b.jl", "b")];
  const out = rattleFile(parts);
  expect(out).toContain("//! - `p/a.jl` (`A_JL`)");
  expect(out).toContain("pub const A_JL: [u8; 2] = [97, 10];\n");
  expect(out).toContain("pub const B_2_JL: [u8; 1] = [98];\n");
  expect(out).toContain('    } else if j == 1 {\n        b"b.jl"\n    } else {\n        b""\n    }');
  expect(out).toContain("    while i < FILE_COUNT {\n        base::print::append(&mut out, file_text(i));\n        i += 1;\n    }\n    out\n}");
  const spec = specFile(parts);
  expect(spec).toContain("texts_0 = prelude_text-A_JL ∷ prelude_text-B_2_JL ∷ []");
  expect(spec).toContain("prelude = flatten texts");
  expect(spec).toContain('names_0 = bytes "a.jl" ∷ bytes "b.jl" ∷ []');
  const proof = proofFile(parts);
  expect(proof).toContain("elim known.if-j-eq0.branch [");
  expect(proof).toContain("elim way0.if-j-eq1.branch [");
  expect(pinsFile([]).endsWith("pub const PINS: [u64; 0] = [];\n")).toBe(true);
});

test("a pin's places are those of its bytes, its file named by index (#2911, #2988)", () => {
  const a = enc("# é\n#@ base/x.jl:2-4\nf\n");
  const b = enc("#@ base/sub/y.jl:10-10\na\n");
  const all = Buffer.concat([a, b]);
  const pins = pinsOf([{ bytes: a }, { bytes: b }]);
  expect(pins.map((p) => [String.fromCharCode(all[p.start]!), p.file, p.line])).toEqual([["f", 0, 2], ["a", 1, 10]]);
  expect(pinsFile([{ bytes: a }, { bytes: b }])).toContain(`pub const PINS: [u64; 2] = [${22n * 2n ** 32n + 2n}, ${(24n + 23n) * 2n ** 32n + 65536n + 10n}];`);
});

test("a pin holds the text of all of Base: 4 MB in 1,000 files (#4608)", () => {
  const p = { start: 4 * 2 ** 20, file: 1_000, line: 65_535 };
  const n = packed(p);
  // as `cli/specs/Places.antt` takes it apart, in 64 bits
  expect([n / 4294967296n, (n / 65536n) % 65536n, n % 65536n]).toEqual([BigInt(p.start), BigInt(p.file), BigInt(p.line)]);
  expect(packed({ start: 2 ** 24 - 1, file: 2 ** 16 - 1, line: 2 ** 16 - 1 })).toBeLessThan(2n ** 64n);
  for (const q of [{ ...p, start: 2 ** 24 }, { ...p, file: 2 ** 16 }, { ...p, line: 2 ** 16 }]) expect(() => packed(q)).toThrow("doesn't fit its bits");
});

test(`the proof grows in a line with the files, which stand in tables of ${TABLE_SIZE} (#4608)`, () => {
  const made = (n: number) => Array.from({ length: n }, (_, i) => part(`p/f${i}.jl`, `f${i}.jl`, "x\n"));
  const sizes = [1, 2, 3].map((k) => proofFile(made(k * 10 * TABLE_SIZE)).length);
  // twice and three times the files, less than a tenth over twice and three times the proof
  expect(sizes[1]! / sizes[0]!).toBeLessThan(2.2);
  expect(sizes[2]! / sizes[0]!).toBeLessThan(3.3);
  const out = rattleFile(made(TABLE_SIZE + 1));
  expect(out).toContain(`    let table = i / ${TABLE_SIZE};\n    let j = i % ${TABLE_SIZE};\n    if table == 0 {\n        file_text_0(j)\n    } else if table == 1 {\n        file_text_1(j)\n`);
  expect(specFile(made(TABLE_SIZE + 1))).toContain(`texts_1 = prelude_text-F${TABLE_SIZE}_JL ∷ []`);
});

test("each generated file's start counts bytes in the joined text (#4030)", () => {
  const parts = [part(`${SOURCE_DIR}/a.jl`, "a.jl", "α\n"), part(`${SYS_DIR}/b.jl`, "b.jl", "b\n")];
  expect(fileLayout(parts)).toEqual({ starts: [0, 3], length: 5 });
  const out = rattleFile(parts);
  expect(out).toContain("pub const FILE_COUNT: u64 = 2;");
  expect(out).toContain("pub const PRELUDE_LEN: usize = 5;");
  expect(out).toContain('    } else if j == 1 {\n        &SYS_B_JL\n    } else {\n        b""\n    }');
  expect(out).toContain("const STARTS: [usize; 2] = [0, 3];");
  const spec = specFile(parts);
  expect(spec).toContain("texts_0 = prelude_text-A_JL ∷ prelude_text-SYS_B_JL ∷ []");
  expect(spec).toContain("starts = 0 ∷ 3 ∷ []");
});

test("a file over the limit, or whose pins name two rc1 files, is refused", () => {
  const dir = mkdtempSync(join(tmpdir(), "prelude-"));
  const src = join(dir, SOURCE_DIR);
  mkdirSync(src, { recursive: true });
  writeFileSync(join(src, "a.jl"), "#@ base/a.jl:1-1\nx\n#@ base/b.jl:1-1\ny\n");
  writeFileSync(join(src, "big.jl"), "#".repeat(MAX_FILE_BYTES + 1));
  writeFileSync(join(src, "c.jl"), "# no pin\n");
  // one block may be longer, up to what a constant may hold
  const block = (n: number) => "#@ base/d.jl:1-1\n" + "x".repeat(n - 18) + "\n";
  writeFileSync(join(src, "d.jl"), block(MAX_BLOCK_BYTES));
  writeFileSync(join(src, "e.jl"), block(MAX_BLOCK_BYTES + 1));
  const got = partsOf(dir);
  expect(got.parts.map((p) => [p.constant, p.rc1])).toEqual([["A_JL", "a.jl"], ["BIG_JL", "big.jl"], ["C_JL", "c.jl"], ["D_JL", "d.jl"], ["E_JL", "d.jl"]]);
  expect(got.problems.length).toBe(3);
  expect(got.problems[0]).toContain("more than one rc1 file");
  expect(got.problems[1]).toContain(`${MAX_FILE_BYTES + 1} bytes, over the ${MAX_FILE_BYTES}`);
  expect(got.problems[2]).toContain(`${MAX_BLOCK_BYTES + 1} bytes, over the ${MAX_BLOCK_BYTES}`);
});

test("the prelude's own pins are its blocks', and each file is under the limit", () => {
  const all = sources().flatMap((s) => blocksIn(s).blocks);
  const { parts, problems } = partsOf();
  expect(problems).toEqual([]);
  const bytes = Buffer.from(preludeBytes());
  const { starts, length } = fileLayout(parts);
  expect(length).toBe(bytes.length);
  expect(starts.map((start, i) => bytes.subarray(start, starts[i + 1]))).toEqual(parts.map((p) => Buffer.from(p.bytes)));
  const got = pinsOf(parts).map((p) => [
    `base/${parts[p.file]!.rc1}`,
    p.line,
    bytes.subarray(p.start, bytes.indexOf(10, p.start)).toString(),
  ]);
  expect(got).toEqual(all.map((b) => [b.rc1, b.made?.line ?? b.from, b.lines[0]!]));
});

test("Base.Sys's files run after Base's, from SYS_FROM on, their constants SYS_'s (#3152)", () => {
  const all = sources().map((s) => s.path);
  const sys = all.filter((f) => f.startsWith(`${SYS_DIR}/`));
  expect(sys.length).toBeGreaterThan(0);
  expect(all.slice(all.length - sys.length)).toEqual(sys);
  expect(constantOf(`${SYS_DIR}/osinfo.jl`)).toBe("SYS_OSINFO_JL");
  const parts = [part(`${SOURCE_DIR}/a.jl`, "a.jl", "abc\n"), part(`${SYS_DIR}/b.jl`, "b.jl", "de\n")];
  expect(sysFrom(parts)).toBe(4);
  expect(rattleFile(parts)).toContain("pub const SYS_FROM: usize = 4;");
});

test("an equal block is equations, each asked of the reference Julia in Base (#4424)", () => {
  const [b] = blocks("p.jl", "#@ base/x.jl:3-6 equal\nconst C = typeof(:)\nC() = (:)\n").blocks;
  expect([b!.equal, b!.expanded, b!.from, b!.to]).toEqual([true, false, 3, 6]);
  expect(equations(b!).lines).toEqual([{ at: "p.jl:2", left: "C", right: "typeof(:)" }, { at: "p.jl:3", left: "C()", right: "(:)" }]);
  expect(equationScript(equations(b!).lines)).toContain('("C()", "(:)", "p.jl:3")');
  const [c] = blocks("p.jl", "#@ base/x.jl:1-1 equal\nf(x) = 1\n").blocks;
  expect(equations(c!).problems).toEqual(["p.jl:2: a line of an equal block is `const LEFT = RIGHT` or `LEFT = RIGHT`, not `f(x) = 1`"]);
});

test("an expanded block is lines NAME() = VALUE, each checked by the reference Julia in its module (#3152)", () => {
  const [b] = blocks(`${SYS_DIR}/o.jl`, "#@ base/osinfo.jl:171-171 expanded\nisunix() = true\n").blocks;
  expect(b!.expanded).toBe(true);
  const got = expansions(b!);
  expect(got.problems).toEqual([]);
  expect(got.lines.map((e) => [e.module, e.name, e.value, e.file, e.from, e.to])).toEqual([["Base.Sys", "isunix", "true", "osinfo.jl", 171, 171]]);
  expect(expansionScript(got.lines)).toContain('(Base.Sys, :isunix, "true", "osinfo.jl", 171, 171,');
  const [c] = blocks("p.jl", "#@ base/x.jl:1-1 expanded\nf(x) = 1\n").blocks;
  expect(expansions(c!).problems).toEqual(["p.jl:2: a line of an expanded block is `NAME() = VALUE`, not `f(x) = 1`"]);
  const [d] = blocks("p.jl", "#@ base/x.jl:1-1\nf() = 1\n").blocks;
  expect(d!.expanded).toBe(false);
});
