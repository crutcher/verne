// Tests of stdlib_reach.ts: how far each stdlib package's module body runs (#2355, layer 7).
import { expect, test } from "bun:test";
import { cut, parseStmts, reach, type Row, stopName, table } from "./stdlib_reach.ts";

const SPLIT = [
  "/l/P/src/P.jl\t1\t3\t10\t20\tusing Base: x",
  "/l/P/src/P.jl\t2\t5\t21\t30\tf(a) = a\t# a tab in its text",
  "/l/Q/src/Q.jl\tnomodule",
  "",
].join("\n");

test("parseStmts reads each file's statements, and a file with no module as null", () => {
  const m = parseStmts(SPLIT);
  expect(m.get("/l/Q/src/Q.jl")).toBeNull();
  expect(m.get("/l/P/src/P.jl")).toEqual([
    { index: 1, line: 3, start: 10, end: 20, text: "using Base: x" },
    { index: 2, line: 5, start: 21, end: 30, text: "f(a) = a\t# a tab in its text" },
  ]);
});

test("cut keeps the first k statements by byte, and closes the module", () => {
  const source = Buffer.from("module é\nα = 1\nβ = 2\nend\n");
  // Byte ranges, not characters: `é`, `α` and `β` are two bytes each.
  const stmts = [
    { index: 1, line: 2, start: 10, end: 16, text: "α = 1" },
    { index: 2, line: 3, start: 17, end: 23, text: "β = 2" },
  ];
  expect(cut(source, stmts, 0).toString()).toBe("module é\n\nend\n");
  expect(cut(source, stmts, 1).toString()).toBe("module é\nα = 1\nend\n");
  expect(cut(source, stmts, 2).toString()).toBe("module é\nα = 1\nβ = 2\nend\n");
});

test("reach finds the statements before the first stop, by few runs", async () => {
  for (const n of [1, 2, 7, 64]) {
    for (let stop = 1; stop <= n; stop++) {
      const asked: number[] = [];
      const got = await reach(n, async (k) => (asked.push(k), k < stop));
      expect(got).toBe(stop - 1);
      expect(asked.length).toBeLessThanOrEqual(Math.ceil(Math.log2(n)));
      expect(asked.every((k) => k > 0 && k < n)).toBe(true);
    }
  }
});

test("stopName prefers the refusal's code, then the exception, then the error line", () => {
  const row: Row = { pkg: "P", ran: 1, total: 2 };
  expect(stopName({ ...row, note: { refusal: "R4102 eval.x (…): …", exception: "Unsupported(4102)" } })).toBe("R4102");
  expect(stopName({ ...row, note: { refusal: "with no code: …", exception: "Unsupported" } })).toBe("Unsupported");
  expect(stopName({ ...row, error: "ERROR: LoadError: boom" })).toBe("ERROR: LoadError: boom");
});

test("table writes a row a package, a whole load as `(loads)`, with `|` escaped", () => {
  const stopped = { index: 2, line: 5, start: 21, end: 30, text: "a | b" };
  const t = table([
    { pkg: "P", ran: 1, total: 2, stopped, note: { refusal: "R1 x", at: "P/src/P.jl:1", statement: "  module P" } },
    { pkg: "Q", ran: 3, total: 3 },
  ]);
  expect(t.split("\n")).toEqual([
    "| Package | Ran | Stops at statement | Stop | Where |",
    "|---|---|---|---|---|",
    "| P | 1/2 | 2 (line 5): `a \\| b` | R1 | P/src/P.jl:1: `module P` |",
    "| Q | 3/3 | (loads) | | |",
  ]);
});
