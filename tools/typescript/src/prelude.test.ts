// Tests of tools/typescript/src/prelude.ts (#2065).
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "../lib/toolkit.ts";
import { equationScript, equations, blocks, constantOf, differs, expansions, expansionScript, fileLayout, MAX_FILE_BYTES, partsOf, pinsFile, pinsOf, preludeBytes, proofFile, rattleFile, SOURCE_DIR, sourceFiles, specFile, SYS_DIR, sysFrom } from "./prelude.ts";

const RC1 = "a\nfunction f(x)\n    x\nend\nb\n";

test("a pin claims the lines below it, to the next pin or the end, its trailing blank lines left out", () => {
  const got = blocks("p.jl", "# a comment\n#@ base/x.jl:2-4\nfunction f(x)\n    x\nend\n\n#@ base/y.jl:1-1\na\n");
  expect(got.problems).toEqual([]);
  expect(got.blocks.map((b) => [b.rc1, b.from, b.to, b.line, b.lines])).toEqual([
    ["base/x.jl", 2, 4, 2, ["function f(x)", "    x", "end"]],
    ["base/y.jl", 1, 1, 7, ["a"]],
  ]);
  expect(blocks("p.jl", "#@ base/x.jl:4\n").problems).toEqual(["p.jl:1: a pin is `#@ base/FILE.jl:A-B`, or that and `expanded`, `equal` or `made L`, not `#@ base/x.jl:4`"]);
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
  expect(out).toContain('    } else if i == 1 {\n        b"b.jl"\n    } else {\n        b""\n    }');
  expect(out).toContain("    base::print::append(&mut out, &A_JL);\n    base::print::append(&mut out, &B_2_JL);\n    out\n}");
  const spec = specFile(parts);
  expect(spec).toContain("prelude = (([] ++ prelude_text-A_JL) ++ prelude_text-B_2_JL)");
  expect(spec).toContain('file_name i = cond (eqb i 0) (bytes "a.jl") (cond (eqb i 1) (bytes "b.jl") ([]))');
  const proof = proofFile(parts);
  expect(proof).toContain("  let s0 : known.borrow-append.new ≡ ([] ++ prelude_text-A_JL) = known.append.ensures.value ∙ ap (λ o. o ++ prelude_text-A_JL) known.new-out.ensures.value in");
  expect(proof).toContain("  let s1 : known.borrow-append-2.new ≡ (([] ++ prelude_text-A_JL) ++ prelude_text-B_2_JL) = known.append-2.ensures.value ∙ ap (λ o. o ++ prelude_text-B_2_JL) s0 in");
  expect(proof).toContain("  unfold prelude in s1");
  expect(proof).toContain("elim known.if-i-eq0.branch [");
  expect(proof).toContain("elim way0.if-i-eq1.branch [");
  expect(pinsFile([]).endsWith("pub const PINS: [u64; 0] = [];\n")).toBe(true);
});

test("a pin's places are those of its bytes, its file named by index (#2911, #2988)", () => {
  const a = enc("# é\n#@ base/x.jl:2-4\nf\n");
  const b = enc("#@ base/sub/y.jl:10-10\na\n");
  const all = Buffer.concat([a, b]);
  const pins = pinsOf([{ bytes: a }, { bytes: b }]);
  expect(pins.map((p) => [String.fromCharCode(all[p.start]!), p.file, p.line])).toEqual([["f", 0, 2], ["a", 1, 10]]);
  expect(pinsFile([{ bytes: a }, { bytes: b }])).toContain(`pub const PINS: [u64; 2] = [${22n * 2n ** 24n + 2n}, ${(24n + 23n) * 2n ** 24n + 65536n + 10n}];`);
});

test("each generated file's start counts bytes in the joined text (#4030)", () => {
  const parts = [part(`${SOURCE_DIR}/a.jl`, "a.jl", "α\n"), part(`${SYS_DIR}/b.jl`, "b.jl", "b\n")];
  expect(fileLayout(parts)).toEqual({ starts: [0, 3], length: 5 });
  const out = rattleFile(parts);
  expect(out).toContain("pub const FILE_COUNT: u64 = 2;");
  expect(out).toContain("pub const PRELUDE_LEN: usize = 5;");
  expect(out).toContain('    } else if i == 1 {\n        &SYS_B_JL\n    } else {\n        b""\n    }');
  expect(out).toContain("    } else if i == 1 {\n        3\n    } else {\n        0\n    }");
  const spec = specFile(parts);
  expect(spec).toContain("file_text i = cond (eqb i 0) (prelude_text-A_JL) (cond (eqb i 1) (prelude_text-SYS_B_JL) ([]))");
  expect(spec).toContain("file_start i = cond (eqb i 0) (0) (cond (eqb i 1) (3) (0))");
});

test("a file over the limit, or whose pins name two rc1 files, is refused", () => {
  const dir = mkdtempSync(join(tmpdir(), "prelude-"));
  const src = join(dir, SOURCE_DIR);
  mkdirSync(src, { recursive: true });
  writeFileSync(join(src, "a.jl"), "#@ base/a.jl:1-1\nx\n#@ base/b.jl:1-1\ny\n");
  writeFileSync(join(src, "big.jl"), "#".repeat(MAX_FILE_BYTES + 1));
  writeFileSync(join(src, "c.jl"), "# no pin\n");
  const got = partsOf(dir);
  expect(got.parts.map((p) => [p.constant, p.rc1])).toEqual([["A_JL", "a.jl"], ["BIG_JL", "big.jl"], ["C_JL", "c.jl"]]);
  expect(got.problems.length).toBe(2);
  expect(got.problems[0]).toContain("more than one rc1 file");
  expect(got.problems[1]).toContain(`${MAX_FILE_BYTES + 1} bytes`);
});

test("the prelude's own pins are its blocks', and each file is under the limit", () => {
  const all = sourceFiles().flatMap((f) => blocks(f, readFileSync(join(ROOT, f), "utf8")).blocks);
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
  const all = sourceFiles();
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
