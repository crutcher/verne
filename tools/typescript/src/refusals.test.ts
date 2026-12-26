// Tests of tools/typescript/src/refusals.ts (#2544).
import { expect, test } from "bun:test";
import { isTestFile, parseRegistry, parseUnmigrated, problems, scanText, showUnmigrated } from "./refusals.ts";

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
