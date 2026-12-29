// Tests of tools/typescript/src/refusals.ts (#2544).
import { expect, test } from "bun:test";
import { codeClashes, heldNames, ownRows, importRefused, isTestFile, parseRegistry, parseUnmigrated, plan, problems, rangeOf, scanText, showUnmigrated, sitesIn, specSites } from "./refusals.ts";

const HEAD = "code\tname\tcrate\tfunction\tissues\twhat";

test("the registry reads its rows, and finds duplicates, bad names, rows out of order and missing issues", () => {
  const ok = parseRegistry(`${HEAD}\n1\tbase.not_callable.function\tbase\tvalues::not_callable\t#2086\ta call\n2\tbase.x.y\tbase\tf\t#1, #2\tz\n`);
  expect(ok.problems).toEqual([]);
  expect(ok.codes.map((c) => [c.code, c.issues])).toEqual([[1, [2086]], [2, [1, 2]]]);
  const bad = parseRegistry(`${HEAD}\n2\tbase.a.b\tbase\tf\t#1\tw\n2\tbase.a.b\tbase\tf\t\tw\n1\tBad\tbase\tf\t#1\tw\n`);
  expect(bad.problems).toEqual([
    "line 3: base.a.b cites no issue (`#N`, comma-separated)",
    "line 3: the code 2 is also on line 2",
    "line 3: the name base.a.b is also on line 2",
    "line 3: the rows aren't in code order",
    "line 4: the name `Bad` isn't dotted lower case (crate.module.function)",
    "line 4: the rows aren't in code order",
  ]);
  expect(parseRegistry("code\n").problems.length).toBe(1);
});

test("a scan finds the codes a site throws or a spec names, and counts bare refusals outside tests", () => {
  const rt = "fn f() -> Exception {\n    Exception::Refused(7)\n}\nfn g() { Exception::Unsupported; Exception::Unsupported }\n";
  expect(scanText("crates/a/src/lib.rt", rt)).toEqual({ uses: [{ file: "crates/a/src/lib.rt", line: 2, code: 7, test: false }], bare: 2 });
  expect(scanText("crates/a/src/lib_tests.rt", rt).bare).toBe(0);
  expect(scanText("crates/a/src/lib_tests.rt", rt).uses[0]?.test).toBe(true);
  expect(scanText("crates/a/specs/Lib.antt", "f x = thrown (refused 7)\ng = unsupported\n")).toEqual({
    uses: [{ file: "crates/a/specs/Lib.antt", line: 1, code: 7, test: false }], bare: 0,
  });
  expect(isTestFile("crates/a/src/tests.rt")).toBe(true);
  expect(isTestFile("crates/a/src/attests.rt")).toBe(false);
});

test("the check wants every code registered and thrown, and no more bare refusals than allowed", () => {
  const codes = parseRegistry(`${HEAD}\n1\tbase.a.b\tbase\tf\t#1\tw\n2\tbase.a.c\tbase\tf\t#1\tw\n`).codes;
  const uses = [
    { file: "crates/a/src/lib.rt", line: 3, code: 1, test: false },
    { file: "crates/a/src/tests.rt", line: 4, code: 2, test: true },
    { file: "crates/a/src/lib.rt", line: 5, code: 9, test: false },
  ];
  const bare = new Map([["crates/a/src/lib.rt", 3], ["crates/b/src/lib.rt", 1]]);
  expect(problems(codes, uses, bare, new Map([["crates/a/src/lib.rt", 3]]))).toEqual([
    "crates/a/src/lib.rt:5: the code 9 isn't in tests/refusals/registry.tsv",
    "tests/refusals/registry.tsv: 2 (base.a.c) is thrown by no site: drop its row",
    "crates/b/src/lib.rt: 1 bare `Exception::Unsupported`, 0 allowed: give the new refusal a code (`Exception::Refused(N)`, registered in tests/refusals/registry.tsv)",
  ]);
});

test("unmigrated.tsv reads back what it writes", () => {
  const m = new Map([["crates/b/src/x.rt", 2], ["crates/a/src/y.rt", 5]]);
  expect([...parseUnmigrated(showUnmigrated(m))]).toEqual([["crates/a/src/y.rt", 5], ["crates/b/src/x.rt", 2]]);
});

test("a file's range is its own row, else its crate's", () => {
  const readme = "| 1–99 | base |\n| 1000–1499 | eval, builtins.rt |\n| 4500–4999 | eval, any other file |\n| 7500–9999 | lower, desugar (lib.rt) |\n";
  expect(rangeOf(readme, "crates/verne/base/src/values.rt")).toEqual([1, 99]);
  expect(rangeOf(readme, "crates/verne/eval/src/builtins.rt")).toEqual([1000, 1499]);
  expect(rangeOf(readme, "crates/verne/eval/src/ops.rt")).toEqual([4500, 4999]);
  expect(rangeOf(readme, "crates/verne/lower/src/lib.rt")).toEqual([7500, 9999]);
  expect(rangeOf(readme, "crates/verne/ir/src/lib.rt")).toBeNull();
});

test("the codemod finds each site's function and spec, and the spec's refusals in the same order", () => {
  const rt = [
    "/// doc",
    "pub fn f(x: u8) -> Outcome",
    "    ensures { result ≡ (e.f (e.eval g) x).0 }",
    "{",
    "    match x {",
    "        0 => Outcome::Thrown(Exception::Unsupported),",
    "        // Exception::Unsupported in a comment",
    "        _ => Outcome::Thrown(Exception::Unsupported),",
    "    }",
    "}",
    "fn g() -> Exception ensures { result ≡ pr.g } { Exception::Unsupported }",
  ].join("\n");
  expect(sitesIn(rt)).toEqual([{ line: 6, fn: "f", spec: "f" }, { line: 8, fn: "f", spec: "f" }, { line: 11, fn: "g", spec: "g" }]);
  const spec = "abbrev pub f : ℕ → Outcome\nf zero = thrown unsupported\nf other =\n  cond c (thrown unsupported) x\n\n-- g\nabbrev pub g : Exception\ng = unsupported\n";
  expect(specSites(spec, "f")).toEqual([{ line: 2, col: 16 }, { line: 4, col: 17 }]);
  expect(specSites(spec, "g")).toEqual([{ line: 8, col: 4 }]);
  expect(specSites(spec, "h")).toEqual([]);
  const sites = [{ line: 6, fn: "f", spec: "f" }, { line: 8, fn: "f", spec: "f" }, { line: 11, fn: "g", spec: "g" }, { line: 12, fn: "g", spec: "g" }, { line: 13, fn: "h", spec: null }];
  const counts: Record<string, number> = { f: 2, g: 1 };
  expect(plan(sites, (s) => counts[s] ?? 0, 2500).map((a) => [a.fn, a.codes, a.specDone])).toEqual([
    ["f", [2500, 2501], true], ["g", [2502, 2503], false], ["h", [2504], false],
  ]);
});

test("a spec file imports `refused` beside its `unsupported`, once", () => {
  const text = "from Rattle.base.specs use Value,\n    unsupported, ok\n\nabbrev pub f : Exception\nf = unsupported\n";
  const once = importRefused(text);
  expect(once.split("\n")[1]).toBe("    unsupported, refused, ok");
  expect(once.split("\n")[4]).toBe("f = unsupported");
  expect(importRefused(once)).toBe(once);
});

test("a code two places name differently is a clash, naming every place that holds each name", () => {
  const held = (label: string, rows: [number, string][]) => ({ label, names: new Map(rows) });
  const main = held("main", [[1503, "eval.eval_ir.declare_global_m.args"]]);
  const stack = [held("#2668", [[1503, "eval.eval_ir.declare_global_m.args"]]), held("#2669", [[1503, "eval.eval_ir.declare_global_m.args"], [1504, "eval.eval_ir.hidden.deferred"]])];
  expect(codeClashes([main, ...stack])).toEqual([]);
  const other = held("#2623", [[1504, "eval.eval_ir.define_where.callee"]]);
  const tree = held("this tree", [[1504, "eval.eval_ir.hidden.deferred"]]);
  expect(codeClashes([main, ...stack, other, tree])).toEqual([
    "R1504 has 2 names: eval.eval_ir.hidden.deferred (#2669, this tree); eval.eval_ir.define_where.callee (#2623)",
  ]);
});

test("a place holds no registry when it has none, or one that doesn't parse", () => {
  expect(heldNames(null)).toBeNull();
  expect(heldNames("not a registry\n")).toBeNull();
  expect(heldNames(`${HEAD}\n7\tbase.a.b\tbase\tf\t#1\tw\n`)).toEqual(new Map([[7, "base.a.b"]]));
  expect(heldNames(`${HEAD}\n`)).toEqual(new Map());
});

test("an open PR's stale base doesn't clash with a rename on main: only the rows it changes count", () => {
  // Main renamed R7; the PR branched before the rename and never touched R7, so it carries the old name.
  const old = heldNames(`${HEAD}\n7\tbase.a.old\tbase\tf\t#1\tw\n`)!;
  const main = { label: "main", names: heldNames(`${HEAD}\n7\tbase.a.new\tbase\tg\t#1\tw\n`)! };
  const stale = heldNames(`${HEAD}\n7\tbase.a.old\tbase\tf\t#1\tw\n8\tbase.b.c\tbase\th\t#2\tw\n`)!;
  expect(codeClashes([main, { label: "#9", names: stale }])).toHaveLength(1);
  expect(ownRows(stale, old)).toEqual(new Map([[8, "base.b.c"]]));
  expect(codeClashes([main, { label: "#9", names: ownRows(stale, old) }])).toEqual([]);
  // A PR that itself names a code main names otherwise still clashes.
  const took = heldNames(`${HEAD}\n7\tbase.a.old\tbase\tf\t#1\tw\n8\tbase.b.d\tbase\th\t#2\tw\n`)!;
  const main8 = { label: "main", names: heldNames(`${HEAD}\n8\tbase.b.c\tbase\th\t#2\tw\n`)! };
  expect(codeClashes([main8, { label: "#9", names: ownRows(took, old) }])).toHaveLength(1);
  expect(ownRows(stale, null)).toEqual(stale);
});
