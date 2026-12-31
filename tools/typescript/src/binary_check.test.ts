// Tests of tools/typescript/src/binary_check.ts (#1890): how it reads the expectations. The check itself
// was compared with tools/python/binary_check.py on full runs, byte for byte (#1890's PR); presubmit runs
// it on the built binary.
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { devProblems, ENDLESS, expectedRun, inDir, knownDifferences, multiPrograms, named, PASSES } from "./binary_check.ts";

const latin1 = (s: string) => Buffer.from(s, "utf8").toString("latin1");

test("a .out file's status line, warnings and output", () => {
  const dir = mkdtempSync(join(tmpdir(), "binary_check_test-"));
  try {
    const out = join(dir, "p.out");
    writeFileSync(out, "ok\n┌ Warning: w\n└ @ FILE:1\nhello\n");
    expect(expectedRun(out)).toEqual(["ok", [latin1("┌ Warning: w"), latin1("└ @ FILE:1")], "hello\n"]);
    writeFileSync(out, "DomainError\nx\n");
    expect(expectedRun(out)).toEqual(["DomainError", [], "x\n"]);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("an expectation names the file by its full path, and by ~/FILE on location lines at home", () => {
  const dir = mkdtempSync(join(tmpdir(), "binary_check_test-"));
  try {
    const full = join(realpathSync(dir), "FILE");
    const text = latin1("in FILE\n   @ Main FILE:2\n└ @ FILE:3\n");
    expect(named(text, dir)).toBe(latin1(`in ${full}\n   @ Main ${full}:2\n└ @ ${full}:3\n`));
    expect(named(text, dir, true)).toBe(latin1(`in ${full}\n   @ Main ~/FILE:2\n└ @ ~/FILE:3\n`));
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("known differences: one program a line, comments and blank lines left out", () => {
  const dir = mkdtempSync(join(tmpdir(), "binary_check_test-"));
  try {
    writeFileSync(join(dir, "known_differences.txt"), "# why\ntests/conformance/run/a.jl  # #12\n\n  b.jl\n");
    expect(knownDifferences(dir)).toEqual(new Set(["tests/conformance/run/a.jl", "b.jl"]));
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("multi-file programs: a folder each with a main.jl, sorted; their folder's path written DIR (#2355)", () => {
  const dir = mkdtempSync(join(tmpdir(), "binary_check_test-"));
  try {
    for (const name of ["b", "a", "none"]) mkdirSync(join(dir, name));
    writeFileSync(join(dir, "a", "main.jl"), "");
    writeFileSync(join(dir, "b", "main.jl"), "");
    writeFileSync(join(dir, "none", "other.jl"), "");
    writeFileSync(join(dir, "main.jl"), "");
    expect(multiPrograms(dir)).toEqual([join(dir, "a", "main.jl"), join(dir, "b", "main.jl")]);
    expect(multiPrograms(join(dir, "absent"))).toEqual([]);
  } finally {
    rmSync(dir, { recursive: true });
  }
  // Output is bytes (one character a byte); the folder's path is text. Only the folder itself, with its `/`, is renamed.
  expect(inDir(latin1("in /w/é/sub/a.jl:2\n   @ /w/é/main.jl:3:1\n/w/éx\n"), "/w/é")).toBe(latin1("in DIR/sub/a.jl:2\n   @ DIR/main.jl:3:1\n/w/éx\n"));
});

test("both passes: the default evaluator (the machine, #2847) and the recursion", () => {
  expect(PASSES).toEqual([
    [[], ""],
    [["--recursion"], " [--recursion]"],
  ]);
});

test("programs that never end are checked by both evaluators, each for the lines it prints first (#921)", () => {
  expect(ENDLESS.map(([name, , lines, ways]) => [name, lines, ways])).toEqual([
    ["a loop after a print", 1, [[], ["--recursion"]]],
    ["a loop that prints", 40000, [[], ["--recursion"]]],
  ]);
  for (const [, text] of ENDLESS) expect(text).toContain("while true");
});

test("the development mode's stderr: the default's, then `verne dev: ` lines, a refusal with its row (#2879)", () => {
  const plain = "ERROR: LoadError: not supported by verne yet [R4]\nin expression starting at /x/FILE:3\n";
  const good = `${plain}verne dev: evaluator: machine\nverne dev: exception: Unsupported(4)\nverne dev: refusal R4 base.not_callable.ref (values::not_callable in base; lifted by #2086): a call\nverne dev: at /x/FILE:3: r(1)\n`;
  expect(devProblems(plain, good, true)).toEqual([]);
  expect(devProblems(plain, `${plain}verne dev: evaluator: machine\nverne dev: exception: Unsupported(4)\n`, true)).toEqual(["no line for R4"]);
  expect(devProblems(plain, `${plain}verne dev: evaluator: machine\nverne dev: refusal R4, not in tests/refusals/registry.tsv\n`, true)).toEqual(["no exception line for R4", "R4 has no registry row"]);
  expect(devProblems(plain, `${plain}evaluator: machine\n`, true)).toEqual(["a line after the report doesn't start `verne dev: `", "the first line doesn't name the evaluator", "no exception line for R4", "no line for R4"]);
  expect(devProblems(plain, `x${plain}`, true)).toEqual(["stderr doesn't start with the default's"]);
  expect(devProblems("", "", false)).toEqual([]);
  expect(devProblems("", "verne dev: evaluator: machine\n", false)).toEqual(["a run that didn't fail wrote more"]);
});
