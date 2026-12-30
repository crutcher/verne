#!/usr/bin/env bun
// Tests of the julia_tests coverage export (#2862): `lib/julia_tests_coverage.ts`, and the areas table
// `julia_tests.ts coverage` reads.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { areaOf, blockerOf, coverageOf, formatCoverage, parseAreas, reachOf, type ReportRow } from "../lib/julia_tests_coverage.ts";
import { ROOT } from "../lib/toolkit.ts";

const TABLE = readFileSync(join(ROOT, "tests", "conformance", "julia_tests", "areas.tsv"), "utf8");
const MEASURED = { measured: "2026-12-26", verne: "0123456789", julia: "1.14.0-rc1", julia_commit: "31c5bbd047612f15edd28bc59753774b3a217f99" };

test("the areas table places a test file by its first matching row, its `*`s filled in", () => {
  const rules = parseAreas(TABLE);
  expect(areaOf(rules, "test/int.jl")).toEqual({ root: "base", group: "base/", file: "base/int.jl" });
  expect(areaOf(rules, "test/strings/basic.jl")).toEqual({ root: "base", group: "base/strings/", file: "base/strings/basic.jl" });
  // A particular row comes before the general one.
  expect(areaOf(rules, "test/strings/types.jl")?.file).toBe("base/strings/substring.jl");
  expect(areaOf(rules, "test/sorting.jl")?.file).toBe("base/sort.jl");
  expect(areaOf(rules, "test/ryu.jl")).toEqual({ root: "base", group: "base/ryu/", file: "base/ryu/Ryu.jl" });
  expect(areaOf(rules, "stdlib/Dates/test/query.jl")).toEqual({ root: "stdlib", group: "Dates", file: "stdlib/Dates/src/query.jl" });
  expect(areaOf(rules, "stdlib/Unicode/test/runtests.jl")).toEqual({ root: "stdlib", group: "Unicode", file: "stdlib/Unicode/src/Unicode.jl" });
  // `*` is one path segment's text: a file deeper than the rows reach is placed by none.
  expect(areaOf(rules, "test/compiler/inference.jl")).toBeNull();
});

test("every file of the corpus is placed by the areas table", () => {
  const rules = parseAreas(TABLE);
  const files = readFileSync(join(ROOT, "tests", "conformance", "julia_tests", "files.txt"), "utf8")
    .split("\n")
    .map((l) => l.replace(/#.*/, "").trim())
    .filter((l) => l !== "" && !l.startsWith("commit "));
  expect(files.length).toBeGreaterThan(0);
  expect(files.filter((f) => areaOf(rules, f) === null)).toEqual([]);
});

test("a file the tree doesn't have is no file: the test still counts for its group", () => {
  const rules = parseAreas(TABLE);
  expect(areaOf(rules, "test/core.jl", (f) => f !== "base/core.jl")).toEqual({ root: "base", group: "base/", file: null });
});

test("a malformed areas row, a `$N` past the pattern's `*`s, or a pattern given twice is an error with its line", () => {
  expect(() => parseAreas("# c\ntest/*.jl\tbase\tbase/\n")).toThrow("areas.tsv:2");
  expect(() => parseAreas("test/x.jl\tbase\tbase/\tbase/$1.jl\n")).toThrow("$1 but test/x.jl has 0");
  expect(() => parseAreas("test/*.jl\tbase\tbase/\t-\ntest/*.jl\tbase\tbase/\t-\n")).toThrow("given twice");
  // Dots and other regex characters in a pattern are literal.
  expect(areaOf(parseAreas("test/a.jl\tbase\tbase/\t-\n"), "test/abjl")).toBeNull();
});

test("a refused program's blocker is its refusal code, or the name it lacks, or what Verne said", () => {
  expect(blockerOf("[R3001] a type parameter")).toBe("R3001");
  expect(blockerOf("lacks include")).toBe("name:include");
  expect(blockerOf("foreign call `jl_getuid`")).toBe("foreign call `jl_getuid`");
  expect(blockerOf("")).toBe("(no refusal code)");
  expect(blockerOf("(unnamed)")).toBe("(no refusal code)");
  expect(blockerOf("(unnamed) | at:r = Ref(1)")).toBe("at:r = Ref(1)");
  // A `using` or `import` refused is the module it loads, as `blockers.tsv` files it.
  expect(blockerOf("(unnamed) | at:using Test")).toBe("load:Test");
  expect(blockerOf("(unnamed) | at:using Base.Ryu")).toBe("load:Base.Ryu");
  expect(blockerOf("(unnamed) | at:import Base: zero, big")).toBe("load:Base");
  expect(blockerOf("(unnamed) | at:using .Main.OffsetArrays")).toBe("load:.");
  expect(blockerOf("(unnamed) | at:usingfoo = 1")).toBe("at:usingfoo = 1");
  expect(blockerOf("x".repeat(100))).toHaveLength(80);
});

const REPORT: ReportRow[] = [
  { id: "test/int.jl:10", verdict: "agree", detail: "" },
  { id: "test/int.jl:11", verdict: "agree", detail: "" },
  { id: "test/int.jl:12", verdict: "refused", detail: "[R3001] x" },
  { id: "test/int.jl:13", verdict: "refused", detail: "[R3001] y" },
  { id: "test/int.jl:14", verdict: "refused", detail: "lacks big" },
  { id: "test/int.jl:15", verdict: "skipped", detail: "in a function" },
  { id: "test/tuple.jl:3", verdict: "known", detail: "#1 | differs" },
  { id: "test/tuple.jl:4", verdict: "julia_error", detail: "UndefVarError" },
  { id: "test/strings/basic.jl:7", verdict: "differ", detail: "ok | line 1" },
  { id: "test/strings/basic.jl:8", verdict: "refused", detail: "lacks big" },
  { id: "stdlib/Dates/test/query.jl:2", verdict: "no_throw", detail: "" },
  { id: "stdlib/Dates/test/io.jl:9", verdict: "timeout", detail: "" },
  { id: "test/compiler/inference.jl:1", verdict: "agree", detail: "" },
];

test("the export counts each test file's verdicts, sums them per area and root, and names the top blockers with their issues", () => {
  const issues = (b: string) => (b === "R3001" ? "#2544" : b === "name:big" ? "#1450" : "");
  const label = (b: string) => (b === "R3001" ? "R3001 eval.params.type_var" : b);
  const c = coverageOf(REPORT, new Set(["test/int.jl:10"]), parseAreas(TABLE), issues, MEASURED, () => true, label);
  const int = c.files.find((f) => f.test === "test/int.jl");
  expect(int?.counts).toMatchObject({ tests: 6, extracted: 5, agree: 2, passing: 1, refused: 3, skipped: 1, known: 0 });
  expect(int?.blockers).toEqual([
    { blocker: "R3001 eval.params.type_var", programs: 2, issues: "#2544" },
    { blocker: "name:big", programs: 1, issues: "#1450" },
  ]);
  const base = c.areas.find((a) => a.root === "base" && a.group === "base/");
  expect(base).toMatchObject({ files: 2, counts: { tests: 8, agree: 2, known: 1, julia_error: 1, refused: 3 } });
  const strings = c.areas.find((a) => a.group === "base/strings/");
  expect(strings?.blockers).toEqual([{ blocker: "name:big", programs: 1, issues: "#1450" }]);
  expect(c.areas.find((a) => a.group === "Dates")).toMatchObject({ files: 2, counts: { no_throw: 1, timeout: 1 } });
  expect(c.roots.base?.tests).toBe(10);
  expect(c.roots.stdlib?.tests).toBe(2);
  // A file no row places counts in the totals, on no area, and is named.
  expect(c.unmapped).toEqual(["test/compiler/inference.jl"]);
  expect(c.totals).toMatchObject({ tests: 13, extracted: 12, agree: 3, refused: 4 });
  expect(Object.keys(c.roots)).toEqual(["base", "stdlib"]);
});

test("the export is deterministic: the report's order doesn't change its bytes, and it reads back as JSON", () => {
  const rules = parseAreas(TABLE);
  const a = formatCoverage(coverageOf(REPORT, new Set(), rules, () => "", MEASURED));
  const b = formatCoverage(coverageOf([...REPORT].reverse(), new Set(), rules, () => "", MEASURED));
  expect(a).toBe(b);
  const back = JSON.parse(a);
  expect(back.verne).toBe("0123456789");
  expect(back.files.map((f: { test: string }) => f.test)).toEqual([
    "stdlib/Dates/test/io.jl",
    "stdlib/Dates/test/query.jl",
    "test/int.jl",
    "test/strings/basic.jl",
    "test/tuple.jl",
  ]);
});

test("a verdict the tool doesn't give is an error, not a silent miscount", () => {
  expect(() => coverageOf([{ id: "test/int.jl:1", verdict: "maybe", detail: "" }], new Set(), parseAreas(TABLE), () => "", MEASURED)).toThrow("maybe");
});

test("stdlib_reach.ts's rows as the export keeps them, by package; the export writes them a row a line (#3236)", () => {
  const rows = reachOf([
    { pkg: "Test", ran: 7, total: 194, stopped: { index: 8 }, note: { refusal: "R2500 eval.x (y): z", at: "stdlib/Random/src/DSFMT.jl:3", statement: "  module DSFMT  " } },
    { pkg: "Base64", ran: 9, total: 9 },
    { pkg: "Printf", ran: 0, total: 64, stopped: { index: 1 }, error: "ERROR: timed out" },
  ]);
  expect(rows).toEqual([
    { pkg: "Base64", ran: 9, total: 9 },
    { pkg: "Printf", ran: 0, total: 64, stop: "ERROR: timed out" },
    { pkg: "Test", ran: 7, total: 194, stop: "R2500", at: "stdlib/Random/src/DSFMT.jl:3", statement: "module DSFMT" },
  ]);
  const rules = parseAreas(TABLE);
  const cov = coverageOf(REPORT, new Set(), rules, () => "", MEASURED);
  expect(formatCoverage(cov)).not.toContain("stdlib_reach");
  cov.stdlib_reach = rows;
  expect(formatCoverage(cov)).toContain('"stdlib_reach": [\n    {"pkg":"Base64","ran":9,"total":9},\n    {"pkg":"Printf"');
  expect(JSON.parse(formatCoverage(cov)).stdlib_reach).toEqual(rows);
});
