// Tests of tools/typescript/src/unsupported.ts (#1784).
import { expect, test } from "bun:test";
import { liftedBy, splitByMain, stale, tally } from "./unsupported.ts";

test("a header's `Lifted by:` line gives its issues; none is null", () => {
  expect(liftedBy("# A gap (#740).\n# Lifted by: #1104\nprintln(1)\n")).toEqual([1104]);
  expect(liftedBy("# Lifted by: #29, #1637\n")).toEqual([29, 1637]);
  expect(liftedBy("# A gap (#740).\nprintln(1)\n")).toBeNull();
  expect(liftedBy("# Lifted by:\n")).toEqual([]);
});

test("the tally lists each issue's programs, in issue order", () => {
  const ps = new Map<string, number[] | null>([["b.jl", [940]], ["a.jl", [793, 940]], ["c.jl", null]]);
  expect([...tally(ps)]).toEqual([[793, ["a.jl"]], [940, ["b.jl", "a.jl"]]]);
});

test("a program is stale when every issue it cites has closed", () => {
  const ps = new Map<string, number[] | null>([["a.jl", [1, 2]], ["b.jl", [1]], ["c.jl", [3]], ["d.jl", null]]);
  const st = new Map([[1, "CLOSED"], [2, "OPEN"], [3, "OPEN"]]);
  expect(stale(ps, st)).toEqual([["b.jl", [1]]]);
});

test("a closed citation the branch's base had and main has changed is the branch's lag, not its own", () => {
  const base = new Map([["a", "1"], ["b", "1"], ["c", "1"]]);
  const main = new Map([["a", "7"], ["c", "1"]]);
  const found: [string, string][] = [["a", "1"], ["b", "1"], ["c", "1"], ["d", "1"]];
  // a: main re-cited it; b: main dropped it; c: main has it too (broken); d: the branch added it.
  expect(splitByMain(found, (k) => base.get(k) ?? null, (k) => main.get(k) ?? null)).toEqual({ mine: ["c", "d"], rebase: ["a", "b"] });
  // A branch that changed the citation itself owns it, whatever main did.
  expect(splitByMain([["a", "2"]], (k) => base.get(k) ?? null, () => null)).toEqual({ mine: ["a"], rebase: [] });
});
