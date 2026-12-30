// Tests of tools/typescript/src/cited.ts (#3730).
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/toolkit.ts";
import { REGISTRY } from "./refusals.ts";
import { DIR } from "./unsupported.ts";
import { citations, main, split, type Citation } from "./cited.ts";

const all: Citation[] = [
  { at: "a.jl", issues: [1] }, { at: "b.jl", issues: [1, 2] }, { at: "R7 (x.y)", issues: [1, 3] },
  { at: "c.jl", issues: [2] }, { at: "d.jl", issues: [] },
];
const run = (args: string[], state: [number, string][] | null, base: string | null = null) => {
  const lines: string[] = [], asked: number[][] = [];
  const code = main(args, () => all, (ns) => { asked.push(ns); return state && new Map(state); }, (s) => lines.push(s), () => base);
  return { code, lines, asked };
};

test("a citation is left when the issues being closed and the closed ones are all it has", () => {
  const { left, held } = split(all, [1], new Map([[2, "OPEN"], [3, "CLOSED"]]));
  expect(left.map((c) => c.at)).toEqual(["a.jl", "R7 (x.y)"]);
  expect(held.map((c) => c.at)).toEqual(["b.jl"]);
});

test("two issues closed together leave what cites both; an unknown state counts as open", () => {
  expect(split(all, [1, 2], new Map()).left.map((c) => c.at)).toEqual(["a.jl", "b.jl", "c.jl"]);
  expect(split(all, [1, 2], new Map()).held.map((c) => c.at)).toEqual(["R7 (x.y)"]);
});

test("it exits 1 and names what is left, and asks only for the other issues' states", () => {
  const r = run(["#1"], [[2, "OPEN"], [3, "CLOSED"]]);
  expect(r.code).toBe(1);
  expect(r.asked).toEqual([[2, 3]]);
  expect(r.lines).toEqual([
    "also cites an open issue: b.jl: #1, #2", "would cite only closed issues: a.jl: #1", "would cite only closed issues: R7 (x.y): #1, #3",
    "2 left without an open issue if #1 closed: re-cite or lift them first"]);
});

test("nothing in the way is 0; GitHub away, no number, or no whole number is 2", () => {
  expect(run(["9"], [])).toEqual({ code: 0, lines: ["nothing waits on #9 alone"], asked: [[]] });
  expect(run(["1"], null).code).toBe(2);
  expect(run([], []).code).toBe(2);
  expect(run(["1", "x"], []).code).toBe(2);
  for (const a of ["1e3", "0x10", "0", "-1", "1.0", ""]) expect(run([a], []).code).toBe(2);
});

test("a checkout behind origin/main is said, and changes no answer", () => {
  const r = run(["9"], [], "abc");
  expect(r.code).toBe(0);
  expect(r.lines[0]).toContain("behind origin/main");
  expect(r.lines.length).toBe(2);
});

test("this checkout's programs and registry are both read, whole", () => {
  const cs = citations();
  const rows = readFileSync(join(ROOT, REGISTRY), "utf8").split("\n").filter((l) => /^\d/.test(l)).length;
  const files = readdirSync(join(ROOT, DIR)).filter((f) => f.endsWith(".jl")).length;
  expect(cs.length).toBe(rows + files);
  expect(cs.some((c) => c.at.startsWith("tests/conformance/unsupported/") && c.issues.length > 0)).toBe(true);
  expect(cs.some((c) => c.at.startsWith("tests/refusals/registry.tsv: R") && c.issues.length > 0)).toBe(true);
});
