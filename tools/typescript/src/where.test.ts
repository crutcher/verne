// Tests of tools/typescript/src/where.ts (#2818), over a small repository made for the test.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fnExtent, goalNames, rattleNames } from "./symbol_index.ts";
import { lookup, main, mentions, render, type World } from "./where.ts";

let dir = "";
let w: World;

function put(path: string, text: string): void {
  const p = join(dir, path);
  mkdirSync(join(p, ".."), { recursive: true });
  writeFileSync(p, text);
}

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "where-"));
  put(
    "crates/math/nat/src/lib.rt",
    [
      "pub mod limbs;",
      "",
      "fn add_limbs(a: &[u64], b: &[u64]) -> Vec<u64>",
      "    ensures value { specs.value result ≡ specs.value a.now",
      "        + specs.value b.now }",
      "    ensures trimmed { specs.Trimmed result }",
      "{",
      "    let n = 1;",
      "    if n > 0 {",
      "        return Vec::new();",
      "    }",
      "    Vec::new()",
      "}",
      "",
      "impl Nat {",
      "    pub fn to_text(&self, base: u64) -> Vec<u8>",
      "        requires { 2 ≤ base }",
      "    {",
      "        Vec::new()",
      "    }",
      "}",
      "",
      "fn add_limbs_fast() {}",
      "",
    ].join("\n"),
  );
  put("crates/math/nat/src/limbs.rt", "pub fn top(x: u64) -> u64 {\n    x\n}\n");
  put(
    "crates/math/nat/specs/Lib.antt",
    "mod specs where\n\n-- The number limbs stand for.\nabbrev pub value : List ℕ → ℕ\nvalue xs = 0\n\nabbrev pub Trimmed : List ℕ → Type 0\nTrimmed xs = ⊤\n",
  );
  put(
    "crates/math/nat/proofs/Lib.antt",
    [
      "from Rattle.nat.crate.needs use add_limbs-returns-goal, add_limbs-loop-i-preserved-goal,",
      "    add_limbs_fast-returns-goal, impl-Nat-to_text-returns-goal, limbs-top-returns-goal",
      "",
      "pub add_limbs-returns {𝓁} : add_limbs-returns-goal {𝓁}",
      "add_limbs-returns known = Trimmed",
      "",
      "pub impl-Nat-to_text-returns {𝓁} : impl-Nat-to_text-returns-goal {𝓁}",
      "",
    ].join("\n"),
  );
  put("crates/math/nat/proofs/Invariants.antt", "abbrev pub add_limbs {𝓁} : add_limbs-given {𝓁, _}\n");
  put("crates/verne/eval/src/builtins.rt", "fn apply(o: u64) -> u64 {\n    if o == 2 {\n        return 0;\n    }\n    o\n}\nfn go() {\n    raise(Exception::Refused(1507));\n}\n");
  put("crates/verne/eval/src/eval_tests.rt", "fn t() {\n    Exception::Refused(1507)\n}\n");
  put(
    "crates/verne/eval/builtins.tsv",
    "key\tname\tkind\tprints\tnothrow\tmin\tmax\tflags\nplus\t+\top\tfalse\tfalse\t1\t-\tfuzz\nminus\t-\top\tfalse\tfalse\t1\t2\tfuzz\nsub\t−\t=minus\tfalse\tfalse\t1\t2\t-\n",
  );
  put("crates/verne/eval/builtins_audit.tsv", "key\tname\tclass\trc1\tmethods\tcovers\tsources\treason\nminus\t-\tstand-in\tBase\t1\t1\tx\tbefore #2725\n");
  put("tests/refusals/registry.tsv", "code\tname\tcrate\tfunction\tissues\twhat\n1507\teval.hidden\teval\teval_ir::hidden\t#2065\ta hidden call\n");
  // More than four users, created in path order: /tmp lists the newest file first, so a missing sort
  // shows there. The first path is an import (#3359).
  put("crates/math/nat/specs/Order.antt", "abbrev pub Sample : ℕ\nSample = 1\n");
  put("crates/math/nat/proofs/A.antt", "from specs use Sample\n");
  put("crates/math/nat/proofs/B.antt", "\nb = Sample" + "\n".repeat(8) + "b2 = Sample\n");
  for (const file of ["C", "D", "E"]) put("crates/math/nat/proofs/" + file + ".antt", file + " = Sample\n");
  w = {
    root: dir,
    crates: new Map([
      ["nat", join(dir, "crates/math/nat")],
      ["eval", join(dir, "crates/verne/eval")],
    ]),
    rattle: join(dir, "no-rattle"),
    cache: join(dir, "build/cache.json"),
  };
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const text = (q: string, opts = {}) => render(lookup(q, opts, w), 15).join("\n");

test("a fn's extent runs to its closing brace, and its clauses join their continuation lines", () => {
  const lines = ["fn f(x: u64) -> u64", "    requires { x > 0", "        & x < 9 }", "    ensures { result ≡ x }", "{", "    if x {", "    }", "    x", "}", "fn g();"];
  expect(fnExtent(lines, 0, 0)).toEqual({ end: 9, clauses: ["requires { x > 0 & x < 9 }", "ensures { result ≡ x }"] });
  expect(fnExtent(lines, 9, 0)).toEqual({ end: 10, clauses: [] });
  const names = rattleNames(["impl Nat {", "    pub fn size(&self) -> u64 {", "        0", "    }", "}"]);
  expect(names).toEqual([{ name: "Nat::size", how: "pub fn", line: 2, scope: "impl", end: 4, clauses: [] }]);
});

test("goal names are found once each, at their first line", () => {
  expect(goalNames(["use a-goal, b-c-goal", "x : a-goal", "a-goalie not-a"])).toEqual([
    { goal: "a-goal", line: 1 },
    { goal: "b-c-goal", line: 1 },
  ]);
});

test("a fn: its lines, contract, specs, goals with their answers, and loop invariants", () => {
  const out = text("add_limbs", { kind: "rattle" });
  expect(out).toContain("fn add_limbs  [nat]  crates/math/nat/src/lib.rt:3-13");
  expect(out).toContain("  ensures value { specs.value result ≡ specs.value a.now + specs.value b.now }");
  expect(out).toContain("specs: value crates/math/nat/specs/Lib.antt:4, Trimmed crates/math/nat/specs/Lib.antt:7");
  // `add_limbs_fast-returns-goal` is the other fn's, though it starts with `add_limbs`.
  expect(out).toContain("goals (add_limbs-…-goal, 2): returns-goal → crates/math/nat/proofs/Lib.antt:4; loop-i-preserved-goal → unanswered");
  expect(out).toContain("loop invariants: crates/math/nat/proofs/Invariants.antt:1");
});

test("a method goes by its owner, and a module's fn by its module", () => {
  expect(text("to_text")).toContain("goals (impl-Nat-to_text-…-goal, 1): returns-goal → crates/math/nat/proofs/Lib.antt:7");
  expect(text("Nat::to_text")).toContain("requires { 2 ≤ base }");
  expect(text("top")).toContain("goals (limbs-top-…-goal, 1): returns-goal → unanswered");
});

test("an AnTT name: its definition, signature, summary and users, its own equations left out", () => {
  const out = text("Trimmed");
  expect(out).toContain("abbrev pub Trimmed  [nat specs]  crates/math/nat/specs/Lib.antt:7  (Rattle.nat.specs)");
  expect(out).toContain("  : List ℕ → Type 0");
  expect(out).toContain("users (2 lines in 2 files, by text): crates/math/nat/proofs/Lib.antt:5, crates/math/nat/src/lib.rt:6");
  expect(text("value")).toContain("  -- The number limbs stand for.");
});

test("the first four users are ordered by path then numeric line, ahead of imports", () => {
  const paths = ["B:2", "B:10", "C:1", "D:1"].map(s => "crates/math/nat/proofs/" + s.replace(":", ".antt:"));
  expect(text("Sample").split("\n")).toContain("  users (6 lines in 5 files, by text): " + paths.join(", "));
});

test("a goal: its fn, where it is named and where answered", () => {
  expect(text("add_limbs-returns-goal").split("\n")).toEqual([
    "goal add_limbs-returns-goal  [nat]",
    "  of fn add_limbs  crates/math/nat/src/lib.rt:3-13",
    "  named at crates/math/nat/proofs/Lib.antt:1",
    "  answered by add_limbs-returns at crates/math/nat/proofs/Lib.antt:4",
  ]);
});

test("a refusal code: its row and its sites, tests counted apart", () => {
  expect(text("R1507").split("\n")).toEqual([
    "refusal R1507 eval.hidden  [eval] eval_ir::hidden  #2065  tests/refusals/registry.tsv:2",
    "  a hidden call",
    "  raised at crates/verne/eval/src/builtins.rt:8; 1 in tests",
  ]);
});

test("a builtin by key or name: its row, operation, class and handlers; an alias has its target's operation", () => {
  expect(text("-", { kind: "builtin" }).split("\n")).toEqual([
    'builtin minus "-"  op  crates/verne/eval/builtins.tsv:3',
    "  op 2 (ops::OP_MINUS); args 1..2; prints false; nothrow false; flags fuzz",
    "  stand-in (rc1: Base): before #2725",
    "  handled at crates/verne/eval/src/builtins.rt:2",
  ]);
  expect(text("sub", { kind: "builtin" })).toContain("op 2 (ops::OP_MINUS)");
});

test("too many hits get one line each, and say how to narrow", () => {
  const hits = Array.from({ length: 20 }, (_, i) => ({ kind: i % 2 ? "antt" : "rattle", lines: [`hit ${i}`, "  more"] }));
  const out = render(hits, 15);
  expect(out.length).toBe(15);
  expect(out[14]).toBe("6 more hits; 20 hits (rattle, antt), one line each: narrow with --kind rattle|antt or --crate C");
  expect(render([{ kind: "x", lines: Array.from({ length: 20 }, (_, i) => `l${i}`) }], 15).at(-1)).toBe("… 6 more lines (--max 20)");
});

test("names match whole", () => {
  expect(mentions("specs.value x", "value")).toBe(true);
  expect(mentions("value-pos x", "value")).toBe(false);
  expect(mentions("values", "value")).toBe(false);
});

test("nothing found exits 1; a bad kind is a usage error", () => {
  expect(main(["no_such_name"], w)).toBe(1);
  expect(main(["x", "--kind", "nope"], w)).toBe(2);
  expect(main(["add_limbs", "--crate", "eval"], w)).toBe(1);
});
