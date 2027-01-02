// Tests of tools/typescript/src/julia_tests.ts and lib/julia_tests.ts (#2551).
import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { closures, components, countBits, downstream, eachBit, emptyGraph, fnOf, type Graph, joinBatch, methodsOf, order, retirements, uses } from "../lib/julia_calls.ts";
import {
  comparisonLines,
  extract,
  type Extracted,
  type FileShape,
  helperDefines,
  helperFiles,
  type Helpers,
  helperNeedsTest,
  keptPackages,
  testLines,
  usesTest,
} from "../lib/julia_tests.ts";
import { juliaCommand, juliaVersion, referenceJulia, ROOT } from "../lib/toolkit.ts";
import {
  type Answer,
  asIssues,
  capped,
  bare,
  blockers,
  bothPasses,
  formatPassing,
  filedIssues,
  filesUnder,
  formatRank,
  inSetup,
  judge,
  loadBlocker,
  loads,
  MAX_OUTPUT,
  packagesOf,
  type Outcome,
  parseFiles,
  parseKnown,
  pruneKnown,
  runBatch,
  rowsBeside,
  parseArgs,
  parsePassing,
  programHash,
  ratchet,
  rank,
  refusalCode,
  parseBlockers,
  parseRegistry,
  pinnedCommit,
  statusOf,
  readBounded,
  traceLines,
  survey,
  TALLY_BLOCKERS,
  tally,
  type Verdict,
  withDownstream,
  withKnown,
  formatStandins,
} from "./julia_tests.ts";

const DATA = join(ROOT, "tools", "typescript", "src", "julia_tests_testdata");
const shape = () => JSON.parse(readFileSync(join(DATA, "sample.json"), "utf8")) as FileShape;
/** A test that starts Julia: bun's 5 s default is shorter than Julia's start on a loaded machine (L2-B29 failed so at load 137). */
const JULIA_MS = 120_000;

const sample = () => extract(shape(), readFileSync(join(DATA, "test", "sample.jl")), "Julia X");
const byId = (xs: Extracted[]) => new Map(xs.map((x) => [x.id.replace("test/sample.jl:", ""), x]));
/** A program's text after its header line. */
const body = (x: Extracted | undefined) => x?.program?.split("\n").slice(1).join("\n");
/** A comparison's lines (#2557): the terms bound once, then the verdict and each term's `repr`, indented `depth` levels. */
const cmp = (depth: number, verdict: string, ...terms: string[]) => {
  const pad = "    ".repeat(depth);
  const lets = terms.map((t, i) => `operand_${i + 1} = (${t})`).join(", ");
  const lines = [`let ${lets}`, `    println(repr(${verdict}))`, ...terms.map((_, i) => `    println(repr(operand_${i + 1}))`), "end"];
  return lines.map((l) => pad + l).join("\n");
};

test.skipIf(juliaVersion() !== referenceJulia())("the fixture's shape is what the reader gives (needs the reference Julia)", () => {
  const [cmd = "", ...args] = juliaCommand(join(ROOT, "tools", "julia", "julia_tests_read.jl"), DATA, "test/sample.jl");
  const done = Bun.spawnSync(capped([cmd, ...args], 300), { cwd: ROOT });
  expect(done.exitCode).toBe(0);
  expect(JSON.parse(done.stdout.toString())).toEqual(shape());
}, JULIA_MS);

test("a test with nothing but Base is the print of its value, in its testset's `let`", () => {
  const x = byId(sample()).get("8");
  expect(x?.need).toBe("literal");
  expect(body(x)).toBe(`let\n${cmp(1, "operand_1 == operand_2", "1 + 1", "2")}\nend\n`);
  expect(x?.program?.split("\n")[0]).toBe("# @test at test/sample.jl:8 of Julia X, extracted by tools/typescript/src/julia_tests.ts (#2551)");
});

test("@test_throws runs the expression last, so the program ends with its error", () => {
  const x = byId(sample()).get("9");
  expect(x?.kind).toBe("throws");
  expect(body(x)).toBe("let\n    div(1, 0)\nend\n");
});

test("setup is the statements that define what the test needs, and no others", () => {
  const xs = byId(sample());
  expect(body(xs.get("17"))).toBe(`let\n    a = 3\n    b = 4\n${cmp(1, "operand_1 == operand_2", "a + 1", "b")}\nend\n`);
  expect(xs.get("17")?.need).toBe("setup");
});

test("a statement that changes a needed name in place is setup; one that only reads it is not", () => {
  const xs = byId(sample());
  expect(body(xs.get("19"))).toBe(`let\n    a = 3\n    v = [1]\n    push!(v, a)\n${cmp(1, "operand_1 == operand_2", "length(v)", "2")}\nend\n`);
  expect(body(xs.get("18"))).not.toContain("push!");
});

test("a helper the test calls comes from the file's top level; one it doesn't call is left out", () => {
  const x = byId(sample()).get("18");
  expect(x?.need).toBe("helpers");
  expect(body(x)).toBe(`double(x) = 2x\nlet\n    a = 3\n${cmp(1, "operand_1 == operand_2", "double(a)", "6")}\nend\n`);
  expect(x?.program).not.toContain("unused");
});

test("a `@testset … for` is its loop; a plain `for` keeps the statements that continue it", () => {
  const xs = byId(sample());
  expect(body(xs.get("23"))).toBe(`for T in (Int8, Int16)\n${cmp(1, "operand_1 == operand_2", "T(1) + T(1)", "2")}\nend\n`);
  expect(xs.get("23")?.need).toBe("wrapped");
  expect(body(xs.get("28"))).toBe(`for x in (1, 2)\n    x == 2 && continue\n${cmp(1, "operand_1 == operand_2", "x", "1")}\nend\n`);
});

test("@inferred is dropped, its expression kept, in the test and in a `let`'s header", () => {
  expect(body(byId(sample()).get("32"))).toBe(`double(x) = 2x\nlet y = (identity(2))\n${cmp(1, "operand_1 == operand_2", "(double(y))", "4")}\nend\n`);
});

test("an `if`'s first branch keeps its header; an `elseif` or `else` branch negates the conditions before it", () => {
  const xs = byId(sample());
  expect(body(xs.get("36"))).toBe(`if true\n${cmp(1, "operand_1 < operand_2", "1", "2")}\nend\n`);
  expect(body(xs.get("38"))).toBe(`if !(true)\n${cmp(1, "operand_1 > operand_2", "1", "2")}\nend\n`);
  expect(body(xs.get("56"))).toBe(`if false\n${cmp(1, "operand_1 == operand_2", "1", "2")}\nend\n`);
  expect(body(xs.get("58"))).toBe(`if !(false) && (1 > 2)\n${cmp(1, "operand_1 == operand_2", "2", "3")}\nend\n`);
  expect(body(xs.get("60"))).toBe(`if !(false) && !(1 > 2)\n${cmp(1, "operand_1 == operand_2", "3", "3")}\nend\n`);
  expect(xs.get("60")?.need).toBe("wrapped");
});

test("keywords go to the call, as Test adds them; `broken=` is skipped", () => {
  const xs = byId(sample());
  expect(body(xs.get("41"))).toBe(`${cmp(0, "(≈)(operand_1, operand_2; atol=1e-12)", "0.1 + 0.2", "0.3")}\n`);
  expect(xs.get("42")).toMatchObject({ skip: "broken" });
});

test("a name from a package keeps the file's `using` lines; a test inside a function is skipped", () => {
  const xs = byId(sample());
  expect(xs.get("43")?.need).toBe("package");
  expect(body(xs.get("43"))).toBe(`using Random\n${cmp(0, "operand_1 isa operand_2", "randstring()", "String")}\n`);
  expect(xs.get("46")).toMatchObject({ skip: "function" });
});

test("given the packages' exports, a whole package's `using` is kept only when it exports a name the program reads", () => {
  const withExports = (names: string[]) =>
    byId(extract(shape(), readFileSync(join(DATA, "test", "sample.jl")), "Julia X", undefined, new Map([["Random", new Set(names)]])));
  expect(body(withExports(["randstring", "shuffle"]).get("43"))).toBe(`using Random\n${cmp(0, "operand_1 isa operand_2", "randstring()", "String")}\n`);
  // No line binds `randstring` by its package's exports: the program has none, and Julia's run says whether
  // the name was a local one the reader took for one from outside.
  expect(body(withExports(["shuffle"]).get("43"))).toBe(`${cmp(0, "operand_1 isa operand_2", "randstring()", "String")}\n`);
  // A package whose exports aren't known keeps its line.
  const unknown = byId(extract(shape(), readFileSync(join(DATA, "test", "sample.jl")), "Julia X", undefined, new Map()));
  expect(unknown.get("43")?.need).toBe("package");
});

test("a macro from a package is a name from outside: given the exports, only its package's `using` comes with it", () => {
  const exports = new Map([
    ["Random", new Set(["randstring"])],
    ["Printf", new Set(["@printf", "@sprintf"])],
  ]);
  const x = byId(extract(shape(), readFileSync(join(DATA, "test", "sample.jl")), "Julia X", undefined, exports)).get("128");
  expect(x?.need).toBe("package");
  expect(body(x)).toBe(`using Printf\n${cmp(0, "operand_1 == operand_2", '@sprintf("%d", 1)', '"1"')}\n`);
  // Without the exports, every `using` before the test is kept.
  expect(body(byId(sample()).get("128"))?.split("\n").slice(0, 2)).toEqual(["using Random", "using Printf"]);
});

test("1.14's `typegroup … end` is a definition of each of its structs: setup for a test that reads one", () => {
  const x = byId(sample()).get("138");
  expect(x?.need).toBe("helpers");
  expect(body(x)?.startsWith("typegroup\n    struct TGA\n")).toBe(true);
});

test("a whole package's `using` keeps the packages that export a wanted name, or whose exports aren't known; other forms are kept as written", () => {
  const exports = new Map([
    ["Random", new Set(["randstring"])],
    ["LinearAlgebra", new Set(["I", "norm"])],
  ]);
  const wanted = new Set(["norm"]);
  expect(keptPackages("using Random", ["Random"], wanted, exports)).toEqual([]);
  expect(keptPackages("using LinearAlgebra", ["LinearAlgebra"], wanted, exports)).toEqual(["LinearAlgebra"]);
  expect(keptPackages("using Random, LinearAlgebra", ["Random", "LinearAlgebra"], wanted, exports)).toEqual(["LinearAlgebra"]);
  expect(keptPackages("using .Main.OffsetArrays, Dates", [".Main.OffsetArrays", "Dates"], wanted, exports)).toEqual([".Main.OffsetArrays", "Dates"]);
  expect(keptPackages("using Test, Random", ["Test", "Random"], wanted, exports)).toEqual([]);
  expect(keptPackages("using Test", ["Test"], wanted, exports)).toEqual([]);
  expect(keptPackages("using Random: shuffle", ["Random"], wanted, exports)).toBeNull();
  expect(keptPackages("import Random", ["Random"], wanted, exports)).toBeNull();
});

test("the packages are the whole-package `using`s' paths, in any block, not the file's own modules", () => {
  const st = (k: string, mods: string[], body: object[] = []) => ({ k, s: 0, e: 0, line: 1, mods, body });
  const f = { path: "t.jl", body: [st("using", ["Random"]), st("testset", [], [st("using", ["Base.MathConstants", ".Mod", "..Test"])])] } as FileShape;
  expect(packagesOf([f])).toEqual(["Base.MathConstants", "Random"]);
});

test("a comparison prints its verdict, then each term (#2557): chains, `!`, `isequal`, `<:`; other tests print their value", () => {
  const xs = byId(sample());
  expect(body(xs.get("49"))).toBe(`${cmp(0, "!(operand_1 == operand_2)", "1", "2")}\n`);
  expect(body(xs.get("50"))).toBe(`${cmp(0, "operand_1 < operand_2 <= operand_3", "1", "2", "3")}\n`);
  expect(body(xs.get("51"))).toBe(`${cmp(0, "isequal(operand_1, operand_2)", "1", "1.0")}\n`);
  expect(body(xs.get("52"))).toBe(`${cmp(0, "operand_1 <: operand_2", "Int", "Integer")}\n`);
  expect(body(xs.get("53"))).toBe("println(repr(iseven(2)))\n");
});

test("a comparison whose text already holds an operand's name prints only its value", () => {
  const src = Buffer.from("operand_1 == 2");
  const st = { k: "test", s: 0, e: 14, line: 1, x: [0, 14], cmp: { neg: false, ops: ["=="], terms: [[0, 9], [13, 14]], infix: true } };
  expect(comparisonLines(src, st)).toBeNull();
  expect(comparisonLines(Buffer.from("x == 2"), { ...st, cmp: { ...st.cmp, terms: [[0, 1], [5, 6]] } })).toBe(cmp(0, "operand_1 == operand_2", "x", "2"));
});

test("setup keeps a method added to Base's function for a type the test uses, and a call made for its effect", () => {
  const xs = byId(sample());
  expect(body(xs.get("69"))).toBe(`struct P\n    x::Int\nend\nBase.isless(a::P, b::P) = isless(a.x, b.x)\n${cmp(0, "operand_1 == operand_2", "min(P(1), P(2))", "P(1)")}\n`);
  expect(body(xs.get("70"))).toBe(`io = IOBuffer()\nwrite(io, "a")\n${cmp(0, "operand_1 == operand_2", "String(take!(io))", "\"a\"")}\n`);
});

test("a package name in a loop's header keeps the `using` lines", () => {
  const x = byId(sample()).get("72");
  expect(x?.need).toBe("package");
  expect(body(x)).toBe(`using Random\nfor c in (pi, length(randstring(4)))\n${cmp(1, "operand_1 > operand_2", "c", "3")}\nend\n`);
});

test("a call with a `do` block keeps its header around the test, with the setup in its body; its arguments are bound", () => {
  const xs = byId(sample());
  expect(body(xs.get("76"))).toBe(`setprecision(53) do\n    s = 2\n${cmp(1, "operand_1 == operand_2", "s + 1", "3")}\nend\n`);
  expect(xs.get("76")?.need).toBe("setup");
  expect(xs.get("76")?.globals).toContain("setprecision");
  expect(body(xs.get("79"))).toBe(`foreach((1, 2)) do k\n${cmp(1, "operand_1 > operand_2", "k", "0")}\nend\n`);
  expect(xs.get("79")?.need).toBe("wrapped");
});

test("a test inside a helper function runs from the function's first call: it is the program's lines there, its other tests `nothing`", () => {
  const xs = byId(sample());
  const fn = (inner: string, other: string) => `function helper(x)\n    y = x + 1\n${inner}\n${other}\nend\nhelper(2)\n`;
  expect(body(xs.get("83"))).toBe(fn(cmp(1, "operand_1 > operand_2", "y", "x"), "    nothing"));
  expect(xs.get("83")?.need).toBe("helpers");
  expect(body(xs.get("84"))).toBe(fn("    nothing", "    sqrt(-(float(x)))"));
  expect(xs.get("84")?.kind).toBe("throws");
  expect(xs.get("46")).toMatchObject({ skip: "function" });
});

test("a program's Base names are those of its test, setup and headers, qualified ones written so", () => {
  const xs = byId(sample());
  expect(xs.get("69")?.globals).toEqual(["==", "Base.isless", "Int", "min"]);
  expect(xs.get("72")?.globals).toEqual([">", "length", "pi"]);
});

test("a refusal's code is read from Verne's status, and named by the registry", () => {
  expect(refusalCode("[R3001]")).toBe(3001);
  expect(refusalCode("[R1501]: foreign call `jl_getuid`")).toBe(1501);
  expect(refusalCode("(unnamed)")).toBeNull();
  const reg = parseRegistry("code\tname\tcrate\tfunction\tissues\twhat\n4\tbase.not_callable.ref\tbase\tvalues::not_callable\t#2086\ta call of a Ref\n");
  expect(reg.get(4)).toEqual({ name: "base.not_callable.ref", issues: "#2086" });
});

test("blockers rank by what they alone block, and in the greedy order that frees most at each step", () => {
  const blocked = new Map([
    ["p1", new Set(["a"])],
    ["p2", new Set(["a"])],
    ["p3", new Set(["b"])],
    ["p4", new Set(["b", "c"])],
    ["p5", new Set(["b", "c"])],
    ["p6", new Set(["b", "c"])],
    ["p7", new Set(["c", "d"])],
  ]);
  const rows = rank(blocked, (b) => (b === "a" ? "#1" : ""));
  const at = (b: string) => rows.find((r) => r.blocker === b);
  expect(rows.map((r) => [r.blocker, r.step, r.frees])).toEqual([
    ["a", 1, 2],
    ["b", 2, 1],
    ["c", 3, 3],
    ["d", 4, 1],
  ]);
  expect([at("a")?.alone, at("b")?.alone, at("c")?.alone, at("b")?.programs, at("a")?.issues]).toEqual([2, 1, 0, 4, "#1"]);
  expect(formatRank(rows).split("\n")[1]).toBe("a\t#1\t2\t2\t1\t2\t0\t0\t0\tp1");
  // Two blockers that only free programs together are never reached by the greedy order.
  const stuck = rank(new Map([["p", new Set(["x", "y"])]]));
  expect(stuck.map((r) => r.step)).toEqual([0, 0]);
});

test("every test of the file is accounted for, in line order", () => {
  expect(sample().map((x) => x.line)).toEqual([8, 9, 17, 18, 19, 23, 28, 32, 36, 38, 41, 42, 43, 46, 49, 50, 51, 52, 53, 56, 58, 60, 69, 70, 72, 76, 79, 83, 84, 91, 93, 98, 99, 108, 112, 115, 122, 125, 128, 138, 144]);
});

test("files.txt pins a commit and lists files; without a commit it is an error", () => {
  const sha = "31c5bbd047612f15edd28bc59753774b3a217f99";
  expect(parseFiles(`# c\ncommit ${sha}\ntest/int.jl  # why\n\ntest/tuple.jl\n`)).toEqual({ commit: sha, files: ["test/int.jl", "test/tuple.jl"] });
  expect(() => parseFiles("test/int.jl\n")).toThrow("pins no commit");
});

test("passing.txt round-trips, sorted by id", () => {
  const set = new Map([["test/b.jl:2", "bb"], ["test/a.jl:10", "aa"]]);
  const text = formatPassing(set);
  expect(text.split("\n").filter((l) => !l.startsWith("#"))).toEqual(["test/a.jl:10\taa", "test/b.jl:2\tbb", ""]);
  expect(parsePassing(text)).toEqual(set);
  expect(programHash("x")).toHaveLength(16);
});

test("a run's status is `ok`, or its error's first line", () => {
  expect(statusOf(0, "")).toBe("ok");
  expect(statusOf(1, "ERROR: LoadError: DivideError: integer division error\nStacktrace:\n")).toBe("DivideError: integer division error");
  expect(statusOf(1, "ERROR: not supported by verne yet\n")).toBe("not supported by verne yet");
  expect(statusOf(137, "")).toBe("exit 137");
});

test("a run's output is held up to a bound, and all of it is counted and hashed", async () => {
  const stream = (...parts: string[]) => new Blob(parts).stream();
  const sha = (t: string) => createHash("sha256").update(t).digest("hex");
  expect(await readBounded(stream("ab", "c"), 3)).toEqual({ text: "abc", bytes: 3, digest: sha("abc") });
  expect(await readBounded(stream("ab", "cd", "ef"), 3)).toEqual({ text: "abc", bytes: 6, digest: sha("abcdef") });
});

test("output past the bound agrees only if the two print the same bytes in all", () => {
  const head = "x".repeat(8);
  const out = (tail: string): Outcome => ({ status: "ok", stdout: head, timedOut: false, bytes: MAX_OUTPUT + tail.length, digest: tail });
  expect(judge("test", out("ab"), out("ab"), "p.jl").verdict).toBe("agree");
  const past = judge("test", out("ab"), out("ac"), "p.jl");
  expect(past.verdict).toBe("differ");
  expect(past.detail).toContain(`past its first ${MAX_OUTPUT} bytes`);
  const short: Outcome = { status: "ok", stdout: head, timedOut: false };
  expect(judge("test", out("ab"), short, "p.jl").detail).toContain("8 bytes against");
});

test("an error's lines are those of the program its stack trace and its expression name", () => {
  const stderr = [
    "ERROR: LoadError: TypeError: in C2, in T, expected T<:Union{Nothing, Int64}, got Type{Float64}",
    "Stacktrace:",
    "   @ Base ../usr/share/julia/base/boot.jl:2",
    "   @ Main /b/programs/test_core.jl_4118.jl:2",
    "   @ /b/programs/test_core.jl_4118.jl:4:5",
    "   @ /b/programs/other_test_core.jl_4118.jl:9",
    "in expression starting at /b/programs/test_core.jl_4118.jl:3",
  ].join("\n");
  expect(traceLines(stderr, "/b/programs/test_core.jl_4118.jl")).toEqual([2, 4, 3]);
  expect(traceLines("ERROR: x\n", "/b/p.jl")).toEqual([]);
});

test("a @test_throws whose Julia error comes from setup, not the test's lines, is Julia's error, not agreement (#2551)", () => {
  const o = (status: string, lines?: number[]): Outcome => ({ status, stdout: "", timedOut: false, ...(lines ? { lines } : {}) });
  const setupError = o("UndefVarError: `C14919` not defined in `Main`", [2]);
  expect(inSetup(setupError, [5, 5])).toBe(true);
  expect(inSetup(o("TypeError: …", [3, 5]), [5, 5])).toBe(false);
  // Unknown lines, or a program without test lines, aren't counted as setup.
  expect(inSetup(o("TypeError: …"), [5, 5])).toBe(false);
  expect(inSetup(setupError)).toBe(false);
  expect(judge("throws", setupError, setupError, "/p.jl", () => false, [5, 5])).toEqual({
    verdict: "julia_error",
    detail: "in setup: UndefVarError: `C14919` not defined in `Main`",
  });
  expect(judge("throws", o("TypeError: x", [5]), o("TypeError: x"), "/p.jl", () => false, [5, 5]).verdict).toBe("agree");
});

test("a program's test lines: its own expression, inside the frames, or inside the helper function it was made from", () => {
  expect(testLines("# h\nx = 1\nlet\n    div(1, 0)\nend\n", "div(1, 0)")).toEqual({ test: [4, 4] });
  expect(testLines("# h\nf() = 1\n", "g(\n  2)")).toEqual({});
  expect(byId(sample()).get("9")?.test).toEqual([3, 3]);
  const mac = imports().get("58");
  expect(mac?.test).toEqual([6, 10]);
});

test("the verdict: agree, differ, refused, and the extractor's own failures", () => {
  const o = (status: string, stdout = "", timedOut = false): Outcome => ({ status, stdout, timedOut });
  expect(judge("test", o("ok", "true\n"), o("ok", "true\n"), "/p.jl").verdict).toBe("agree");
  expect(judge("test", o("ok", "0.30000000000000004\n"), o("ok", "0.30000000000000004\n"), "/p.jl").verdict).toBe("agree");
  expect(judge("test", o("ok", "true\n"), o("ok", "false\n"), "/p.jl").verdict).toBe("differ");
  expect(judge("test", o("ok", "true\n"), o("not supported by verne yet"), "/p.jl")).toEqual({ verdict: "refused", detail: "(unnamed)" });
  expect(judge("test", o("ok"), o("not supported by verne yet: foreign call `f`"), "/p.jl").detail).toBe("foreign call `f`");
  expect(judge("test", o("UndefVarError: `x` not defined"), o("ok"), "/p.jl").verdict).toBe("julia_error");
  expect(judge("throws", o("ok"), o("ok"), "/p.jl").verdict).toBe("no_throw");
  expect(judge("throws", o("DivideError: integer division error"), o("DivideError: integer division error"), "/p.jl").verdict).toBe("agree");
  expect(judge("test", o("ok", "true\n"), o("timeout", "", true), "/p.jl").verdict).toBe("timeout");
});

test("the expected-pass set: a member that fails or changes is bad; one no longer given is missing; agreement outside is fresh", () => {
  const v = (id: string, verdict: Verdict["verdict"], hash: string): Verdict => ({ id, verdict, hash, detail: "" });
  const passing = new Map([["t/a.jl:1", "h1"], ["t/a.jl:2", "h2"], ["t/a.jl:3", "h3"], ["t/a.jl:4", "h4"], ["t/b.jl:1", "h5"]]);
  const vs = [v("t/a.jl:1", "agree", "h1"), v("t/a.jl:2", "refused", "h2"), v("t/a.jl:3", "agree", "new"), v("t/a.jl:5", "agree", "h6"), v("t/a.jl:6", "differ", "h7")];
  const r = ratchet(passing, ["t/a.jl"], vs);
  expect(r.bad.map((x) => x.id)).toEqual(["t/a.jl:2", "t/a.jl:3"]);
  expect(r.missing).toEqual(["t/a.jl:4"]);
  expect(r.fresh.map((x) => x.id)).toEqual(["t/a.jl:5"]);
  // #3117: a program outside both lists that differs is a wrong answer no list tracks
  expect(r.untracked.map((x) => x.id)).toEqual(["t/a.jl:6"]);
  const k = ratchet(passing, ["t/a.jl"], vs, new Map([["t/a.jl:6", "why, #1"]]));
  expect(k.untracked).toEqual([]);
});

test("known differences: each cites its issue; a listed program that differs is `known`, and one that stops differing is stale", () => {
  const known = parseKnown("# comment\n\ntest/tuple.jl:191 # getindex(t, :), #2555\n");
  expect(known).toEqual(new Map([["test/tuple.jl:191", "getindex(t, :), #2555"]]));
  expect(() => parseKnown("test/tuple.jl:191 # no issue\n")).toThrow("cites no issue");
  expect(withKnown({ verdict: "differ", detail: "d" }, "why, #1")).toEqual({ verdict: "known", detail: "why, #1 | d" });
  expect(withKnown({ verdict: "refused", detail: "r" }, "why, #1").verdict).toBe("refused");
  expect(withKnown({ verdict: "differ", detail: "d" }, undefined).verdict).toBe("differ");
  const v = (id: string, verdict: Verdict["verdict"]): Verdict => ({ id, verdict, hash: "h", detail: "" });
  const r = ratchet(new Map(), ["t/a.jl"], [v("t/a.jl:1", "known"), v("t/a.jl:2", "agree")], new Map([["t/a.jl:1", "x, #1"], ["t/a.jl:2", "y, #2"], ["t/a.jl:3", "z, #3"]]));
  expect(r.stale.map((x) => x.id)).toEqual(["t/a.jl:2"]);
  expect(r.missing).toEqual(["t/a.jl:3"]);
});

test("both evaluators must agree: the machine's verdict stands, marked, only where the recursion agrees", () => {
  const agree = { verdict: "agree" as const, detail: "" };
  expect(bothPasses(agree, agree)).toEqual(agree);
  expect(bothPasses(agree, { verdict: "refused", detail: "x" })).toEqual({ verdict: "refused", detail: "[--machine] x" });
  expect(bothPasses({ verdict: "differ", detail: "d" }, { verdict: "refused", detail: "x" })).toEqual({ verdict: "differ", detail: "d" });
});

test("the tally counts verdicts, then refusals and skips by reason", () => {
  const vs: Verdict[] = [
    { id: "a", verdict: "refused", detail: "(unnamed)", hash: "" },
    { id: "b", verdict: "refused", detail: "(unnamed)", hash: "" },
    { id: "c", verdict: "agree", detail: "", hash: "" },
    { id: "d", verdict: "skipped", detail: "else", hash: "" },
  ];
  expect(tally(vs)).toBe("refused\t2\nagree\t1\nskipped\t1\n\nrefused, by blocker:\n  2\t(no refusal code)\n\nnot extracted, by why:\n  1\telse\n");
});

test("the tally names refusals by blocker, the development mode's too, and folds the long tail", () => {
  const refused = (id: string, detail: string): Verdict => ({ id, verdict: "refused", detail, hash: "" });
  const vs = [refused("a", "[R3001]"), refused("b", "(unnamed) | at:x = Ref(1)"), refused("c", "(unnamed) | at:x = Ref(1)")];
  expect(tally(vs)).toContain("refused, by blocker:\n  2\tat:x = Ref(1)\n  1\tR3001\n");
  const many = Array.from({ length: TALLY_BLOCKERS + 3 }, (_, i) => refused(`p${i}`, `[R${1000 + i}]`));
  expect(tally(many)).toContain(`  3\t(3 more blockers: julia_tests.ts coverage, rank)\n`);
});

test("a refusal with no code is named by the development mode's statement (#2879)", () => {
  const ok: Outcome = { status: "ok", stdout: "true\n", timedOut: false };
  const refused = (dev?: Outcome["dev"]): Outcome => ({ status: "not supported by verne yet", stdout: "", timedOut: false, ...(dev ? { dev } : {}) });
  expect(judge("test", ok, refused({ exception: "Unsupported", at: "p.jl:3", statement: "f(x)" }), "p.jl")).toEqual({ verdict: "refused", detail: "(unnamed) | at:f(x)" });
  expect(judge("test", ok, refused(), "p.jl")).toEqual({ verdict: "refused", detail: "(unnamed)" });
  const coded: Outcome = { status: "not supported by verne yet [R3001]", stdout: "", timedOut: false, dev: { statement: "f(x)" } };
  expect(judge("test", ok, coded, "p.jl").detail).toBe("[R3001]");
});

test("the survey counts each group's tests by kind, need and skip", () => {
  const rows = survey(sample()).trimEnd().split("\n").map((l) => l.split("\t"));
  const head = rows[0] ?? [];
  const all = rows.find((r) => r[0] === "= all") ?? [];
  const at = (c: string) => all[head.indexOf(c)];
  expect(rows.map((r) => r[0])).toEqual(["group", "= Base", "= all", "test"]);
  expect([at("@test"), at("@throws"), at("literal"), at("helpers"), at("skip:else"), at("skip:function")]).toEqual(["38", "3", "8", "6", "0", "1"]);
});

// ---- the call graph (layer 4)

/** A graph from `[program, direct callees]` and `[function, callees]` pairs. */
function graphOf(programs: [string, string[]][], calls: [string, string[]][]): Graph {
  const g = emptyGraph();
  for (const [id, d] of programs) g.direct.set(id, new Set(d));
  for (const [f, cs] of calls) g.calls.set(f, new Set(cs));
  for (const s of [...g.calls.values(), ...g.direct.values()]) for (const f of s) if (!g.calls.has(f)) g.calls.set(f, new Set());
  return g;
}

test("a batch's lines join into methods of functions: a method's lines are merged, its own calls dropped, numbers are the batch's", () => {
  const g = emptyGraph();
  joinBatch(
    g,
    [
      '{"id":"t.jl:1","direct":[1]}',
      '{"node":1,"module":"Base","name":"gcd","probe":"gcd","file":"intfuncs.jl","line":53,"spec":"s","calls":[2]}',
      '{"node":2,"module":"Base","name":"_gcd","probe":"Base._gcd","file":"intfuncs.jl","line":80,"spec":"s","calls":[]}',
      '{"node":3,"module":"Base","name":"gcd","probe":"gcd","file":"intfuncs.jl","line":159,"spec":"s","calls":[1]}',
      '{"node":2,"module":"Base","name":"_gcd","probe":"Base._gcd","file":"intfuncs.jl","line":80,"spec":"s","calls":[4]}',
      '{"node":4,"module":"Base","name":"abs","probe":"abs","file":"int.jl","line":1,"spec":"s","calls":[]}',
      '{"id":"t.jl:2","direct":[3],"error":"UndefVarError: x"}',
      "",
    ].join("\n"),
  );
  joinBatch(g, '{"id":"t.jl:3","direct":[1]}\n{"node":1,"module":"Base","name":"abs","probe":"abs","file":"int.jl","line":1,"spec":"s","calls":[]}\n');
  const gcd53 = "gcd @ Base intfuncs.jl:53 s";
  const gcd159 = "gcd @ Base intfuncs.jl:159 s";
  const _gcd = "Base._gcd @ Base intfuncs.jl:80 s";
  const abs = "abs @ Base int.jl:1 s";
  expect([...(g.direct.get("t.jl:1") ?? [])]).toEqual([gcd53]);
  expect([...(g.direct.get("t.jl:3") ?? [])]).toEqual([abs]);
  expect([...(g.calls.get(gcd53) ?? [])]).toEqual([_gcd]);
  expect([...(g.calls.get(gcd159) ?? [])]).toEqual([gcd53]);
  expect([...(g.calls.get(_gcd) ?? [])]).toEqual([abs]);
  expect([fnOf(g, gcd159), fnOf(g, _gcd), fnOf(g, "x")]).toEqual(["gcd", "Base._gcd", "x"]);
  expect(methodsOf(g).get("gcd")?.size).toBe(2);
  expect(g.errors.get("t.jl:2")).toBe("UndefVarError: x");
});

test("bit sets count and list their members", () => {
  const b = new Uint32Array(3);
  for (const i of [0, 31, 32, 70]) b[i >>> 5] = (b[i >>> 5] ?? 0) | (1 << (i & 31));
  expect(countBits(b)).toBe(4);
  expect([...eachBit(b)]).toEqual([0, 31, 32, 70]);
});

test("components: a cycle is one; a component comes after those it reaches; closures share a cycle's set", () => {
  // 0 → 1 ⇄ 2 → 3; 4 alone.
  const succ = [[1], [2], [1, 3], [], []];
  const { comp, count } = components(5, (i) => succ[i] ?? []);
  expect(count).toBe(4);
  expect(comp[1]).toBe(comp[2]);
  expect((comp[3] as number) < (comp[1] as number) && (comp[1] as number) < (comp[0] as number)).toBe(true);
  const sets = closures(5, (i) => succ[i] ?? [], (i) => [i], 5);
  expect(sets.map((s) => [...eachBit(s)])).toEqual([[0, 1, 2, 3], [1, 2, 3], [1, 2, 3], [3], [4]]);
  expect(sets[1]).toBe(sets[2] as Uint32Array);
  // A long chain does not overflow the stack.
  const n = 200_000;
  const chain = closures(n, (i) => (i + 1 < n ? [i + 1] : []), (i) => (i === n - 1 ? [0] : []), 1);
  expect(countBits(chain[0] as Uint32Array)).toBe(1);
});

test("the dependency order: a program whose reach holds another's comes after it", () => {
  const g = graphOf(
    [
      ["big", ["f"]],
      ["small", ["h"]],
      ["mid", ["g"]],
      ["other", ["k"]],
    ],
    [
      ["f", ["g", "k"]],
      ["g", ["h"]],
      ["h", []],
      ["k", []],
    ],
  );
  expect(order(g).map((p) => [p.id, p.reach])).toEqual([
    ["other", 1],
    ["small", 1],
    ["mid", 2],
    ["big", 4],
  ]);
  const u = uses(g);
  expect([u.get("h"), u.get("f")]).toEqual([
    { direct: 1, reach: 3 },
    { direct: 1, reach: 1 },
  ]);
  expect(uses(g, (id) => id === "mid").get("h")).toEqual({ direct: 0, reach: 1 });
});

test("downstream: what a lacking function needs passes through lacking functions; a function Verne has is a leaf", () => {
  // p1 → f (lacks) → g (lacks) → h (has) → k (lacks); p2 → h; p3 → g, and a name of its own.
  const g = graphOf(
    [
      ["p1", ["f"]],
      ["p2", ["h"]],
      ["p3", ["g"]],
    ],
    [
      ["f", ["g"]],
      ["g", ["h"]],
      ["h", ["k"]],
      ["k", []],
    ],
  );
  const lacks = (f: string) => f !== "h";
  const gaps = new Map([
    ["p1", new Set(["name:f"])],
    ["p2", new Set(["R7 x"])],
    ["p3", new Set(["name:g", "name:typemax"])],
  ]);
  const d = downstream(g, lacks, gaps);
  // g: below p1, p3 and f; alone for f (its only need besides itself) and none else.
  expect(d.get("name:g")).toEqual({ programs: 2, functions: 1, alone: 1 });
  expect(d.get("name:f")).toEqual({ programs: 1, functions: 0, alone: 0 });
  // k is behind h, which Verne has: nothing needs it.
  expect(d.get("name:k")).toBeUndefined();
  expect(d.get("R7 x")).toEqual({ programs: 1, functions: 0, alone: 1 });
  expect(d.get("name:typemax")).toEqual({ programs: 1, functions: 0, alone: 0 });
  // By issue: f and g lifted by one issue, so p1 and f have it alone; p3 needs typemax too.
  const byIssue = downstream(g, lacks, gaps, (b) => (b === "name:f" || b === "name:g" ? "#9" : b));
  expect(byIssue.get("#9")).toEqual({ programs: 2, functions: 1, alone: 2 });
});

test("today's blockers gain the lacking functions a refused program calls, written bare", () => {
  const all: Extracted[] = [
    { id: "t.jl:1", path: "t.jl", line: 1, kind: "test", program: "x", globals: ["typemax"] },
    { id: "t.jl:2", path: "t.jl", line: 2, kind: "test", program: "y", globals: [] },
    { id: "t.jl:3", path: "t.jl", line: 3, kind: "test", program: "z", globals: [] },
  ];
  const report: Verdict[] = ["t.jl:1", "t.jl:2", "t.jl:3"].map((id) => ({ id, verdict: "refused", detail: id === "t.jl:3" ? "[R4]" : "(unnamed)", hash: "" }));
  const g = graphOf(
    [
      ["t.jl:1", ["getindex"]],
      ["t.jl:2", ["Base.literal_pow"]],
    ],
    [],
  );
  const lacks = new Set(["typemax", "getindex", "Base.literal_pow"]);
  const { blocked, unexplained } = blockers(all, report, new Map([[4, { name: "base.x", issues: "#2" }]]), lacks, g);
  expect([...(blocked.get("t.jl:1") ?? [])]).toEqual(["name:typemax", "name:getindex"]);
  expect(unexplained).toEqual(["t.jl:2"]);
  expect([...(blocked.get("t.jl:3") ?? [])]).toEqual(["R4 base.x"]);
  expect([bare("gcd"), bare("=="), bare("Base.divgcd"), bare("Base.:(==)"), bare("Base.Math.sin_kernel")]).toEqual([true, true, false, false, false]);
});

test("a program's loads are its `using` and `import` lines' modules, a continued line read whole", () => {
  const program = "import Base: checked_abs,\n    checked_neg # a note\nusing Random, Sockets\nusing .Main.Helper\nimport Base.Ryu\nimport Base.:+\nimport .Mod: x as y\nx = 1";
  expect(loads(program)).toEqual(["import Base", "using Random", "using Sockets", "using .Main.Helper", "import Base.Ryu", "import .Mod"]);
  expect(loads(program).map(loadBlocker)).toEqual(["load:Base", "load:Random", "load:Sockets", "load:.", "load:Base.Ryu", "load:."]);
});

test("a load blocker's issues are its module's line in blockers.tsv, or the nearest module above it that has one", () => {
  const filed = new Map([
    ["load:Base", "#2354"],
    ["load:Base.Ryu.Deep", "#9"],
    ["name:x", "#1"],
  ]);
  expect(["load:Base.Ryu", "load:Base.Ryu.Deep.More", "load:Random", "name:x", "name:x.y"].map((b) => filedIssues(filed, b))).toEqual(["#2354", "#9", "", "#1", ""]);
});

test("a statement blocker's issues are its own line, else the first `at~` pattern that finds it", () => {
  const filed = parseBlockers("# a comment\nat:x = 1\t#5\twhy\nat~^primitive type \t#1445\twhy\nat~\\[\t#2060\twhy\nat~=\\s*\\[\t#9\twhy\n");
  expect(["at:x = 1", "at:primitive type P 8 end", "at:A = [1]", "at:x = 2", "name:[", "load:Base"].map((b) => filedIssues(filed, b))).toEqual(["#5", "#1445", "#2060", "", "", ""]);
  expect(() => parseBlockers("at~([\t#1\twhy\n")).toThrow("not a pattern");
});

test("a refused program is blocked by each module it loads that Verne can't", () => {
  const all: Extracted[] = [
    { id: "t.jl:1", path: "t.jl", line: 1, kind: "test", program: "using Random\nusing Base.Ryu\nx", globals: [] },
    { id: "t.jl:2", path: "t.jl", line: 2, kind: "test", program: "using Test\ny", globals: [] },
  ];
  const report: Verdict[] = ["t.jl:1", "t.jl:2"].map((id) => ({ id, verdict: "refused", detail: "(unnamed)", hash: "" }));
  const { blocked, unexplained } = blockers(all, report, new Map(), new Set(), emptyGraph(), new Set(["using Random", "using Base.Ryu"]));
  expect([...(blocked.get("t.jl:1") ?? [])]).toEqual(["load:Random", "load:Base.Ryu"]);
  expect(unexplained).toEqual(["t.jl:2"]);
});

test("rows gain downstream counts, and blockers only the graph finds; issues group blockers", () => {
  const rows = rank(new Map([["p", new Set(["name:a"])]]));
  const down = new Map([
    ["name:a", { programs: 1, functions: 0, alone: 1 }],
    ["name:Base.b", { programs: 1, functions: 3, alone: 0 }],
  ]);
  const all = withDownstream(rows, down, (b) => (b === "name:Base.b" ? "#5" : ""));
  expect(all.map((r) => [r.blocker, r.step, r.down.functions, r.issues])).toEqual([
    ["name:a", 1, 0, ""],
    ["name:Base.b", 0, 3, "#5"],
  ]);
  expect(parseBlockers("# c\nname://\t#10, #11\tRational\n")).toEqual(new Map([["name://", "#10, #11"]]));
  expect(() => parseBlockers("name:x\t10\n")).toThrow();
  const issues = (b: string) => (b === "name:a" || b === "name:b" ? "#1" : "");
  expect(asIssues(new Map([["p", new Set(["name:a", "name:b", "name:c"])]]), issues)).toEqual(new Map([["p", new Set(["#1", "name:c"])]]));
});

test("a function's methods count once downstream, their needs joined; a program reaches only the methods it calls", () => {
  // show has two methods: one needs a (lacking), one needs b (lacking). p calls the first only.
  const g = graphOf([["p", ["show1"]]], [
    ["show1", ["a"]],
    ["show2", ["b"]],
  ]);
  g.fn.set("show1", "show");
  g.fn.set("show2", "show");
  const d = downstream(g, () => true, new Map([["p", new Set<string>()]]));
  expect(d.get("name:a")).toEqual({ programs: 1, functions: 1, alone: 0 });
  // p needs show and a; show's methods together need a and b.
  expect(d.get("name:b")).toEqual({ programs: 0, functions: 1, alone: 0 });
  expect(d.get("name:show")).toEqual({ programs: 1, functions: 0, alone: 0 });
  expect(uses(g).get("show")).toEqual({ direct: 1, reach: 1 });
  expect(uses(g).get("b")).toEqual({ direct: 0, reach: 0 });
});

test("a program starts with `using Test` only when it uses Test: a macro of Test's, Test named, or an export read", () => {
  const none = new Set<string>();
  expect(usesTest(none, "x = 1\nprintln(repr(x + 1))")).toBe(false);
  expect(usesTest(none, "macro testintersect(a, b)\n    :(@test $a <: $b)\nend")).toBe(true);
  expect(usesTest(none, "@testset \"t\" begin end")).toBe(true);
  expect(usesTest(none, "s = Test.GenericString(\"a\")")).toBe(true);
  expect(usesTest(none, "module Inner\n    using ..Test\nend")).toBe(true);
  expect(usesTest(new Set(["GenericString"]), "GenericString(\"a\")")).toBe(true);
  // A name that only starts like Test's, or a field so called, is not Test.
  expect(usesTest(none, "struct TestNumber end\n@testintersect2 x\ny = a.Test")).toBe(false);
});

test("a helper file that uses Test without loading it brings `using Test`; one that loads it doesn't", () => {
  expect(helperNeedsTest("function generic_map_tests(m)\n    @test m(+, [1]) == [1]\nend")).toBe(true);
  expect(helperNeedsTest("module StridedArrays\nusing Test: @test_throws\nf(a) = @test_throws ErrorException a()\nend")).toBe(false);
  expect(helperNeedsTest("module OffsetArrays\nstruct OffsetArray end\nend")).toBe(false);
});

// ---- scale (layer 5)

const helped = (tree?: string, helpers?: Helpers) =>
  extract(
    JSON.parse(readFileSync(join(DATA, "helped.json"), "utf8")) as FileShape,
    readFileSync(join(DATA, "test", "helped.jl")),
    "Julia X",
    tree,
    undefined,
    helpers,
  );

/** The helper files' shapes, as the reader gives them (`helpers.jsonl`), and what each defines. */
const helperShapes = () =>
  readFileSync(join(DATA, "helpers.jsonl"), "utf8")
    .split("\n")
    .filter((l) => l !== "")
    .map((l) => JSON.parse(l) as FileShape);
const known = (): Helpers => {
  const defined = new Map(helperShapes().map((h) => [h.path, helperDefines(h)]));
  return { needsTest: () => false, defines: (file) => defined.get(file) };
};

test.skipIf(juliaVersion() !== referenceJulia())("the include fixture's shape is what the reader gives (needs the reference Julia)", () => {
  const [cmd = "", ...args] = juliaCommand(join(ROOT, "tools", "julia", "julia_tests_read.jl"), DATA, "test/helped.jl");
  const done = Bun.spawnSync(capped([cmd, ...args], 300), { cwd: ROOT });
  expect(done.exitCode).toBe(0);
  expect(JSON.parse(done.stdout.toString())).toEqual(JSON.parse(readFileSync(join(DATA, "helped.json"), "utf8")));
}, JULIA_MS);

test("a test whose names come from an included helper file loads it from the tree; without the tree it is skipped", () => {
  const [needs, plain] = helped("../src/C", known());
  expect(needs?.need).toBe("included");
  expect(needs?.program?.split("\n").slice(1, 3)).toEqual(['include("../src/C/test/testhelpers/Helper.jl")', "using .Main.Helper"]);
  expect(plain?.need).toBe("literal");
  expect(plain?.program).not.toContain("include");
  expect(helped()[0]?.skip).toBe("include");
});

test.skipIf(juliaVersion() !== referenceJulia())("the helper files' shapes are what the reader gives, a module's exports with them (needs the reference Julia)", () => {
  const [cmd = "", ...args] = juliaCommand(join(ROOT, "tools", "julia", "julia_tests_read.jl"), DATA, "test/testhelpers/Helper.jl", "test/testhelpers/Env.jl");
  const done = Bun.spawnSync(capped([cmd, ...args], 300), { cwd: ROOT });
  expect(done.exitCode).toBe(0);
  expect(done.stdout.toString()).toBe(readFileSync(join(DATA, "helpers.jsonl"), "utf8"));
}, JULIA_MS);

test("what a helper file defines: its statements' names at any depth, and its modules' exports", () => {
  const [helper, env] = helperShapes();
  expect([...helperDefines(helper ?? { path: "" })].sort()).toEqual(["Helper", "twice"]);
  expect([...helperDefines(env ?? { path: "" })].sort()).toEqual(["env_defined", "env_flag"]);
  const shape = JSON.parse(readFileSync(join(DATA, "helped.json"), "utf8")) as FileShape;
  expect(helperFiles(shape, readFileSync(join(DATA, "test", "helped.jl")))).toEqual(["test/testhelpers/Env.jl", "test/testhelpers/Helper.jl"]);
});

test("a `using` or `import` that binds names of its own comes only as setup, when the program reads one", () => {
  const xs = helped("../src/C", known());
  for (const x of xs) expect(x.program ?? "").not.toContain("LibGit2");
  const meta = xs.at(-1)?.program ?? "";
  expect(meta).toContain("\nimport Base.Meta\n");
});

test("a program loads only the helper files that define a name it reads (#2924); unknown ones, all", () => {
  const [needs, , where, env] = helped("../src/C", known());
  expect(needs?.program).not.toContain("Env.jl");
  // A name no helper file defines is the reader's mistake: the program runs without them, as Julia says.
  expect(where?.need).toBe("literal");
  expect(where?.program).not.toContain("include");
  expect(where?.program).not.toContain("Main.Helper");
  expect(env?.need).toBe("included");
  expect(env?.program?.split("\n").slice(1, 3)).toEqual(['include("../src/C/test/testhelpers/Env.jl")', "println(repr(env_flag))"]);
  // What the helper files define unknown, every one before the test is loaded.
  const guessed = helped("../src/C")[0]?.program?.split("\n").slice(1, 4);
  expect(guessed).toEqual(['include("../src/C/test/testhelpers/Env.jl")', 'include("../src/C/test/testhelpers/Helper.jl")', "using .Main.Helper"]);
  expect(helped("../src/C")[0]?.program).toContain("\nusing Main.Helper\n");
});

const included = () =>
  extract(
    JSON.parse(readFileSync(join(DATA, "included.json"), "utf8")) as FileShape,
    readFileSync(join(DATA, "test", "included.jl")),
    "Julia X",
    "../src/C",
  );

test.skipIf(juliaVersion() !== referenceJulia())("the second include fixture's shape is what the reader gives (needs the reference Julia)", () => {
  const [cmd = "", ...args] = juliaCommand(join(ROOT, "tools", "julia", "julia_tests_read.jl"), DATA, "test/included.jl");
  const done = Bun.spawnSync(capped([cmd, ...args], 300), { cwd: ROOT });
  expect(done.exitCode).toBe(0);
  expect(JSON.parse(done.stdout.toString())).toEqual(JSON.parse(readFileSync(join(DATA, "included.json"), "utf8")));
}, JULIA_MS);

test("an include by joinpath(@__DIR__, …) loads its joined path; one inside an earlier testset doesn't hold back a later test", () => {
  const [joined, own, pkg] = included();
  const load = 'include("../src/C/test/testhelpers/Helper.jl")';
  expect(joined?.need).toBe("included");
  expect(joined?.program?.split("\n")[1]).toBe(load);
  expect(own?.need).toBe("included");
  expect(own?.program?.split("\n")[1]).toBe(load);
  expect(pkg?.need).toBe("package");
  expect(pkg?.program?.split("\n")[1]).toBe("using Base.MathConstants");
  expect(pkg?.program?.split("\n").slice(1).join("\n")).not.toContain("include(");
});

test("a method whose argument is only `::Type{T}` needs T: the struct comes with it", () => {
  const tagged = included()[3];
  expect(tagged?.program?.split("\n").slice(1, 4)).toEqual(["struct Tag end", "const tagged = Ref(1)", "Base.precision(::Type{Tag}) = tagged[]"]);
});

test("an include under `if !isdefined(@__MODULE__, :X)` loads its file as a plain one does", () => {
  const guarded = included()[4];
  expect(guarded?.need).toBe("included");
  expect(guarded?.program?.split("\n")[1]).toBe('include("../src/C/test/testhelpers/Helper.jl")');
});

test("a module read only as `M.@m` or `@M.m` inside a quote comes as setup", () => {
  expect(imports().get("69")?.program).toContain("module Mod");
  expect(imports().get("71")?.program).toContain("module Mod");
});

test("a module that reads another as `..Mod` brings it; `Test` read by name brings `using Test`", () => {
  const nested = imports().get("77")?.program ?? "";
  expect(nested.indexOf("module Mod\n")).toBeGreaterThan(0);
  expect(nested.indexOf("module Mod\n")).toBeLessThan(nested.indexOf("module Mod2"));
  expect(imports().get("78")?.program?.split("\n")[1]).toBe("using Test");
});

test("a module's `using ..Test` is `using Test` in the program, which runs in Main", () => {
  const program = byId(sample()).get("91")?.program ?? "";
  expect(program).toContain("\nusing Test\n");
  expect(program).not.toContain("..Test");
});

test("a module that holds tests is setup for a later test that reads it, with its tests `nothing`", () => {
  const program = byId(sample()).get("93")?.program ?? "";
  expect(program.split("\n").slice(1, 6)).toEqual(["using Test", "module Inner", "    using ..Test", "    nothing", "end"]);
});

test("a macro's code calls what it quotes: the function it names comes with the macro", () => {
  const x = byId(sample()).get("144");
  expect(body(x)?.split("\n").slice(0, 2)).toEqual(["quoted_helper(x) = x + 1", "macro callsquoted(x)"]);
});

test("a `using .Main: X` picked as setup reads what a helper file defines in Main: the program loads it", () => {
  const x = included()[6];
  expect(x?.need).toBe("included");
  const lines = x?.program?.split("\n") ?? [];
  expect(lines).toContain('include("../src/C/test/testhelpers/InMain.jl")');
  expect(lines.indexOf("using .Main: thrice")).toBeGreaterThan(lines.indexOf('include("../src/C/test/testhelpers/InMain.jl")'));
});

test("a `using .X` of an included helper's module is kept, after the load", () => {
  const used = included()[5];
  expect(used?.need).toBe("included");
  expect(used?.program?.split("\n").slice(1, 4)).toEqual([
    'include("../src/C/test/testhelpers/Helper.jl")',
    "using Base.MathConstants",
    "using .Helper",
  ]);
});

const imports = () =>
  new Map(
    extract(
      JSON.parse(readFileSync(join(DATA, "imports.json"), "utf8")) as FileShape,
      readFileSync(join(DATA, "test", "imports.jl")),
      "Julia X",
      "../src/C",
    ).map((x) => [x.id.replace("test/imports.jl:", ""), x]),
  );

test.skipIf(juliaVersion() !== referenceJulia())("the imports fixture's shape is what the reader gives (needs the reference Julia)", () => {
  const [cmd = "", ...args] = juliaCommand(join(ROOT, "tools", "julia", "julia_tests_read.jl"), DATA, "test/imports.jl");
  const done = Bun.spawnSync(capped([cmd, ...args], 300), { cwd: ROOT });
  expect(done.exitCode).toBe(0);
  expect(JSON.parse(done.stdout.toString())).toEqual(JSON.parse(readFileSync(join(DATA, "imports.json"), "utf8")));
}, JULIA_MS);

test("an `import` of the file's own module is setup for the name it binds, and brings the module", () => {
  const x = imports().get("13");
  expect(x?.need).toBe("helpers");
  expect(x?.program).toContain("module Mod");
  expect(x?.program?.split("\n").slice(-7, -6)).toEqual(["import .Mod: x as x2"]);
  // Not as a package's `using` before the program: `Mod` isn't defined there yet.
  expect(x?.program?.split("\n")[1]).toBe("module Mod");
});

test("a macro the file defines, or imports under another name, is setup for the statements that call it", () => {
  expect(imports().get("16")?.program).toContain("import .Mod.@plus1 as @p");
  const f = imports().get("22")?.program ?? "";
  expect(f).toContain("macro same(e)");
  expect(f.indexOf("macro same(e)")).toBeLessThan(f.indexOf("@same f() = 4"));
});

test("a name interpolated into a quote is a use", () => {
  expect(imports().get("25")?.program).toContain("module Mod");
});

test("a statement after the test in a loop isn't setup for the names the loop binds anew", () => {
  const x = imports().get("30");
  expect(x?.need).toBe("wrapped");
  expect(x?.program).not.toContain("g(T)");
});

test("`using X` is setup for X, in place, not a package line before the program", () => {
  const x = imports().get("34");
  expect(x?.need).toBe("setup");
  expect(x?.program?.split("\n").slice(1, 2)).toEqual(["using Base.MathConstants"]);
});

test("a loop that calls helpers holding tests runs each helper's tests from its own call, and no other helper", () => {
  const checks = imports().get("43")?.program ?? "";
  expect(checks.split("\n").slice(-4)).toEqual(["for T in (Int, Float64)", "    checks(T)", "end", ""]);
  expect(imports().get("46")?.program).not.toContain("checks(");
});

test("`(c::T)(y) = …` is a method on calls of a T, picked with T, and defines no name of its own", () => {
  expect(imports().get("55")?.program?.split("\n").slice(1, 3)).toEqual(["struct Callable end", "(c::Callable)(y) = y + 1"]);
});

test("a macro only a helper's tests call comes with the test that calls it", () => {
  expect(imports().get("58")?.program?.split("\n")[1]).toBe("macro same(e)");
});

test("a change through Base's properties is setup only for a test that reads that path (#2551)", () => {
  expect(imports().get("83")?.program).not.toContain("pop!(");
  expect(imports().get("84")?.program).toContain("pop!(Base.Experimental._hint_handlers[Core.typename(MethodError)])");
});

test("`@enum` defines its type and each instance", () => {
  expect(imports().get("88")?.program).toContain("@enum Fruit apple orange");
});

test("`@__DIR__` in a program is the test file's directory in the exported tree", () => {
  expect(imports().get("65")?.program).toContain('include(joinpath(joinpath(@__DIR__, "../src/C/test"), "testhelpers", "Helper.jl"))');
});

test("a helper module read by its name (`Helper = Main.Helper`) loads its include", () => {
  const x = imports().get("39");
  expect(x?.need).toBe("included");
  expect(x?.program?.split("\n")[1]).toBe('include("../src/C/test/testhelpers/Helper.jl")');
});

test.skipIf(juliaVersion() !== referenceJulia())("every program of the imports fixture runs in Julia (needs the reference Julia)", () => {
  const dir = join(ROOT, "build", "julia_tests_test", "programs");
  mkdirSync(dir, { recursive: true });
  cpSync(join(DATA, "test"), join(ROOT, "build", "julia_tests_test", "src", "C", "test"), { recursive: true });
  const outs: string[] = [];
  for (const [id, x] of imports()) {
    writeFileSync(join(dir, "imports.jl"), x.program as string);
    const [cmd = "", ...args] = juliaCommand(join(dir, "imports.jl"));
    const done = Bun.spawnSync(capped([cmd, ...args], 300), { cwd: ROOT });
    outs.push(`${id} ${done.exitCode} ${done.stdout.toString().split("\n")[0]}`);
  }
  expect(outs).toEqual(["13 0 true", "16 0 true", "22 0 true", "25 0 true", "30 0 true", "34 0 true", "39 0 true", "43 0 true", "46 0 true", "55 0 true", "58 0 true", "65 0 true", "69 0 true", "71 0 true", "77 0 true", "78 0 true", "83 0 true", "84 0 true", "88 0 true"]);
}, JULIA_MS);

test.skipIf(juliaVersion() !== referenceJulia())("the program that loads a helper runs in Julia from where programs are written (needs the reference Julia)", () => {
  const dir = join(ROOT, "build", "julia_tests_test", "programs");
  mkdirSync(dir, { recursive: true });
  cpSync(join(DATA, "test"), join(ROOT, "build", "julia_tests_test", "src", "C", "test"), { recursive: true });
  const x = helped("../src/C")[0] as Extracted;
  writeFileSync(join(dir, "helped.jl"), x.program as string);
  const [cmd = "", ...args] = juliaCommand(join(dir, "helped.jl"));
  const done = Bun.spawnSync(capped([cmd, ...args], 300), { cwd: ROOT });
  expect(done.stdout.toString()).toBe("true\n4\n4\n");
}, JULIA_MS);

test("Verne stopping at a Base name or a macro it lacks is a refusal; at the program's own name, a difference", () => {
  const julia: Outcome = { status: "ok", stdout: "true\n", timedOut: false };
  const verne = (name: string): Outcome => ({ status: `UndefVarError: \`${name}\` not defined in \`Main\``, stdout: "", timedOut: false });
  const lacks = (n: string) => n.startsWith("@") || n === "include";
  expect(judge("test", julia, verne("include"), "p.jl", lacks)).toEqual({ verdict: "refused", detail: "lacks include" });
  expect(judge("test", julia, verne("@test"), "p.jl", lacks)).toEqual({ verdict: "refused", detail: "lacks @test" });
  expect(judge("test", julia, verne("x"), "p.jl", lacks).verdict).toBe("differ");
  // Julia's own error is the same: the program agrees.
  const same: Outcome = { status: "UndefVarError: `include` not defined in `Main`", stdout: "", timedOut: false };
  expect(judge("throws", same, verne("include"), "p.jl", lacks).verdict).toBe("agree");
  const report: Verdict[] = [{ id: "t.jl:1", verdict: "refused", detail: "lacks include", hash: "" }];
  const all: Extracted[] = [{ id: "t.jl:1", path: "t.jl", line: 1, kind: "test", program: "x", globals: [] }];
  expect([...(blockers(all, report, new Map(), new Set()).blocked.get("t.jl:1") ?? [])]).toEqual(["name:include"]);
});

test("pruning known differences takes their lines off; a line `as` one taken off inherits its reason (#2686)", () => {
  const text = [
    "# a comment",
    "test/a.jl:1 # one bug, #10",
    "test/a.jl:2 # as test/a.jl:1, #10",
    "test/a.jl:3 # as test/a.jl:1, #10",
    "test/b.jl:7 # `<<` as for `>>`, #11",
    "test/b.jl:8 # another, #12",
    "",
  ].join("\n");
  expect(pruneKnown(text, new Set(["test/a.jl:1", "test/b.jl:8"]))).toBe(
    ["# a comment", "test/a.jl:2 # one bug, #10", "test/a.jl:3 # as test/a.jl:2, #10", "test/b.jl:7 # `<<` as for `>>`, #11", ""].join("\n"),
  );
  expect(parseKnown(pruneKnown(text, new Set(["test/a.jl:1"]))).size).toBe(4);
  expect(pruneKnown(text, new Set())).toBe(text);
});

// ---- julia_error causes (layer 19)

test("`ex = @test_throws …` is a test, and setup for a later test that reads `ex`: `ex` is `(; value = <the exception>)`", () => {
  const xs = byId(sample());
  expect(body(xs.get("98"))).toBe("let\n    m = 3\n    sqrt(-m)\nend\n");
  expect(body(xs.get("99"))?.split("\n").slice(0, 3)).toEqual(["let", "    m = 3", "    ex = (; value = (try; sqrt(-m); catch err; err; end))"]);
});

test("a name an `if` assigns in a branch is defined after it; so is one `eval(Meta.parse(\"…\"))` defines", () => {
  const xs = byId(sample());
  expect(body(xs.get("108"))).toContain("if m_flag\n    my_eq = (==)\nelse\n    my_eq = isapprox\nend\nprintln(repr(my_eq(1, 1)))");
  expect(body(xs.get("112"))?.startsWith('eval(Meta.parse("""function parsed_fn(x)')).toBe(true);
});

test("a frame that binds `repr` hides Base's: the program prints with `Base.repr`; elsewhere with `repr`", () => {
  const xs = byId(sample());
  expect(body(xs.get("115"))).toContain("    let operand_1 = (repr), operand_2 = (\"1\")\n        println(Base.repr(operand_1 == operand_2))");
  expect(body(xs.get("112"))).toContain("    println(repr(operand_1 == operand_2))");
});

test("a call made for its effect with a `do` block, or a `->` function first, changes its first other argument: it is setup", () => {
  const xs = byId(sample());
  expect(body(xs.get("122"))?.split("\n").slice(0, 4)).toEqual(["d1 = Dict{Symbol,Int}()", "get!(d1, :k) do", "    1", "end"]);
  expect(body(xs.get("125"))?.split("\n").slice(0, 2)).toEqual(["d2 = Dict{Symbol,Int}()", "get!(() -> 2, d2, :k)"]);
});

test("#2970: the commit @julia_src pins is read from MODULE.bazel's rule for it, not from another archive's", () => {
  const module = readFileSync(join(ROOT, "MODULE.bazel"), "utf8");
  const files = readFileSync(join(ROOT, "tests/conformance/julia_tests/files.txt"), "utf8");
  const commit = pinnedCommit(module);
  expect(commit).toMatch(/^[0-9a-f]{40}$/);
  expect(files).toContain(commit ?? "-"); // julia_tests' pin and Bazel's agree, so the repository is used
  const other = 'http_archive(\n    name = "other",\n    strip_prefix = "julia-' + "a".repeat(40) + '",\n)\n';
  expect(pinnedCommit(other)).toBeUndefined();
  expect(pinnedCommit(other + 'http_archive(\n    name = "julia_src",\n    sha256 = "x",\n    strip_prefix = "julia-' + "b".repeat(40) + '",\n)\n')).toBe("b".repeat(40));
});

test("#2970: filesUnder lists files under the directories, sorted, as `git ls-tree -r --name-only` does", () => {
  const root = join(ROOT, "build", "julia_tests", "test-files-under");
  mkdirSync(join(root, "base", "strings"), { recursive: true });
  mkdirSync(join(root, "stdlib", "Dates", "src"), { recursive: true });
  for (const f of ["base/strings/io.jl", "base/Base.jl", "stdlib/Dates/src/Dates.jl", "README.md"]) writeFileSync(join(root, f), "");
  expect(filesUnder(root, ["base", "stdlib", "absent"])).toEqual(["base/Base.jl", "base/strings/io.jl", "stdlib/Dates/src/Dates.jl"]);
});

const effects = () =>
  new Map(
    extract(
      JSON.parse(readFileSync(join(DATA, "effects.json"), "utf8")) as FileShape,
      readFileSync(join(DATA, "test", "effects.jl")),
      "Julia X",
      "../src/C",
    ).map((x) => [x.id.replace("test/effects.jl:", ""), x]),
  );
const lines = (x: { program?: string } | undefined) => (x?.program ?? "").split("\n").slice(1).join("\n");

test.skipIf(juliaVersion() !== referenceJulia())("the effects fixture's shape is what the reader gives (needs the reference Julia)", () => {
  const [cmd = "", ...args] = juliaCommand(join(ROOT, "tools", "julia", "julia_tests_read.jl"), DATA, "test/effects.jl");
  const done = Bun.spawnSync(capped([cmd, ...args], 300), { cwd: ROOT });
  expect(done.exitCode).toBe(0);
  expect(JSON.parse(done.stdout.toString())).toEqual(JSON.parse(readFileSync(join(DATA, "effects.json"), "utf8")));
}, JULIA_MS);

test("a test before a @test_throws that changes a name it reads is its setup, run for the change (#3135)", () => {
  const x = effects();
  expect(lines(x.get("6"))).toBe("let\n    s = Set([1, 2])\n    pop!(s, 1) == 1\n    pop!(s, 1)\nend\n");
  // A stream's `read` changes it: the second read is at its end.
  expect(lines(x.get("12"))).toBe('let\n    io = IOBuffer("a")\n    read(io, UInt8) == 0x61\n    read(io, UInt8)\nend\n');
  // In a helper function, the test before is run too, not `nothing`.
  expect(lines(x.get("17"))).toContain("    read(io, UInt8) == 0x61\n    read(io, UInt8)\nend");
});

test("a deletion of a method or binding the program reads is its setup, with the statement that found the method (#3135)", () => {
  const x = effects();
  // `m` is defined twice: only h's `m = which(…)` and its deletion are picked, not g's.
  expect(lines(x.get("28"))).toBe("h(x) = 3\nm = which(h, (Any,))\nBase.delete_method(m)\nh(1)\n");
  expect(lines(x.get("33"))).toContain("Base.delete_binding(@__MODULE__, :gone)\nread_gone()");
});

test("a stand-in's retirement follows its whole chain through what would run from Base's source, to what Verne lacks (#3001)", () => {
  // s (a stand-in) calls t (another stand-in) and h (Verne has it); t calls a (lacking), which calls b (lacking);
  // h calls c (lacking), behind a function Verne has, so not needed.
  const g = graphOf([], [
    ["s", ["t", "h"]],
    ["t", ["a"]],
    ["a", ["b"]],
    ["b", []],
    ["h", ["c"]],
    ["c", []],
  ]);
  const lacks = (f: string) => ["a", "b", "c"].includes(f);
  const r = retirements(g, lacks, new Set(["s", "t"]));
  expect(r.get("s")).toEqual({ methods: 1, blockers: ["a", "b"] });
  expect(r.get("t")).toEqual({ methods: 1, blockers: ["a", "b"] });
  // A stand-in whose chain meets only what Verne has is ready.
  expect(retirements(g, () => false, new Set(["s"])).get("s")).toEqual({ methods: 1, blockers: [] });
  // No program reaches it: no methods.
  expect(retirements(g, lacks, new Set(["z"])).get("z")).toEqual({ methods: 0, blockers: [] });
});

test("standins.tsv names each stand-in by the graph's function, `-` where no program reaches it", () => {
  const g = graphOf([], [["Base.thisind", ["Base.Fix2"]], ["Base.Fix2", []]]);
  const text = formatStandins(g, (f) => f === "Base.Fix2", [
    { key: "thisind", name: "thisind", cls: "stand-in", rc1: "Base" },
    { key: "zz", name: "zz", cls: "stand-in", rc1: "Base" },
    { key: "add", name: "add_int", cls: "primitive", rc1: "Core.Intrinsics" },
  ]);
  expect(text.split("\n")).toEqual(["key\tname\tfunction\tmethods\tblockers\tchain", "thisind\tthisind\tBase.thisind\t1\t1\tBase.Fix2", "zz\tzz\t-\t0\t-\t-", ""]);
});

test("check --all is a flag, so presubmit's replay of every program takes no value (#3223)", () => {
  const { flags, values, paths } = parseArgs(["--all", "test/int.jl"]);
  expect(flags.has("--all")).toBe(true);
  expect(values.size).toBe(0);
  expect(paths).toEqual(["test/int.jl"]);
});

/** A batch binary's stand-in: it answers each ask with its path's last letter, ends at `die`, and is silent at `hang`. */
function fakeBatch(): string {
  const path = join(mkdtempSync(join(tmpdir(), "batch-")), "batch");
  writeFileSync(path, '#!/bin/sh\nwhile read -r way p; do\n  case $p in die) exit 7;; hang) exec sleep 60;; esac\n  printf "0 2 0\\n%s\\n" "$way"\ndone\n');
  chmodSync(path, 0o755);
  return path;
}

test("each answer of a batch comes by itself; one program that ends or blocks the process costs the others nothing", async () => {
  const got: string[] = [];
  const answered: Answer = (ask, o) => void got.push(`${ask}: ${o.status} ${o.stdout.trim()}`);
  let asked = 0;
  const alive = async () => ++asked > 0;
  await runBatch([fakeBatch()], ["r a", "r die", "m b", "r hang", "r c"], 1, alive, answered);
  expect(got).toEqual(["r a: ok r", "r die: exit 7 ", "m b: ok m", "r hang: timeout ", "r c: ok r"]);
  expect(asked).toBe(2);
});

test("a batch binary that answers nothing any more stops the count, and blames no program", async () => {
  const got: string[] = [];
  const run = runBatch([fakeBatch()], ["r a", "r die", "r c"], 5, async () => false, (ask) => void got.push(ask));
  await expect(run).rejects.toMatchObject({ status: 3 });
  expect(got).toEqual(["r a"]);
});

test("a count's options, and the rows beside its report", () => {
  const { values, paths } = parseArgs(["--part", "2/8", "--jobs", "6", "--limit", "30", "test/int.jl"]);
  expect([...["--part", "--jobs", "--limit"].map((f) => values.get(f)), ...paths]).toEqual(["2/8", "6", "30", "test/int.jl"]);
  expect(rowsBeside("x/report.tsv")).toBe("x/report.rows");
});
