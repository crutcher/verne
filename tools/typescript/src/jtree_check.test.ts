// Tests of tools/typescript/src/jtree_check.ts and lib/jtree.ts (ported from tools/python/jtree_check.py
// and jtree.py, #829, #1818). The round trip against Julia is compared with the Python tool's in the
// port's commit; these need no Julia. The printer's cases are jtree_test.py's (the rest of them, and the forms, are jtree.test.ts's).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Leaf, Node, oneLine, PrintError, source, write } from "../lib/jtree.ts";
import { PyRandom } from "../lib/pyrandom.ts";
import { fill, Gen, parseArgs } from "./jtree_check.ts";
import { pyRepr } from "../lib/pyrepr.ts";

test("seed 1 draws the programs and layouts the Python tool drew", () => {
  // jtree_check_testdata/seed1.txt: the first 20 of Python's `Gen(random.Random(1))`, each as its tree
  // on one line, then `repr(source(tree, gen.draw))`.
  const want = readFileSync(join(import.meta.dir, "jtree_check_testdata", "seed1.txt"), "utf8").split("\n");
  const gen = new Gen(new PyRandom(1));
  for (let i = 0; i < 20; i++) {
    const t = gen.program();
    expect(oneLine(t)).toBe(want[2 * i] ?? "");
    expect(pyRepr(source(t, gen.draw))).toBe(want[2 * i + 1] ?? "");
  }
});

const L = (t: string) => new Leaf(t, "Identifier");
const I = (t: string) => new Leaf(t, "Integer");
const call = (a: Leaf | Node, op: string, b: Leaf | Node) => new Node("call-i", [a, L(op), b]);

test("the tree's forms: one node on each line, and on one line", () => {
  const t = call(L("x"), "+", I("1"));
  expect(write(t)).toBe("(call-i\n  x::Identifier\n  +::Identifier\n  1::Integer)\n");
  expect(oneLine(t)).toBe("(call-i x::Identifier +::Identifier 1::Integer)");
  expect(oneLine(new Node("block", []))).toBe("(block)");
});

test("precedence and chains", () => {
  expect(source(call(L("a"), "+", call(L("b"), "*", L("c"))))).toBe("a + b * c");
  // A chain's own left operand would join it.
  expect(source(call(call(L("a"), "+", L("b")), "+", L("c")))).toBe("(a + b) + c");
  expect(source(call(L("a"), "-", call(L("b"), "-", L("c"))))).toBe("a - (b - c)");
  // Bit shifts bind tighter than `*`.
  expect(source(call(call(I("8"), "%", I("4")), ">>", L("y")))).toBe("(8 % 4) >> y");
  expect(source(call(I("8"), "%", call(I("4"), ">>", L("y"))))).toBe("8 % 4 >> y");
});

test("unary and juxtaposition against power, and ranges in a conditional", () => {
  expect(source(call(I("-1"), "^", I("2")))).toBe("(-1) ^ 2");
  expect(source(call(new Node("juxtapose", [I("4"), L("y")]), "^", I("2")))).toBe("(4y) ^ 2");
  expect(source(new Node("call-pre", [L("-"), I("1")]))).toBe("-(1)");
  expect(source(new Node("?", [L("a"), call(L("x"), ":", L("y")), L("b")]))).toBe("a ? (x : y) : b");
});

test("what has no source", () => {
  expect(() => source(new Node("call-pre", [L("-"), new Node("tuple-p", [L("a"), L("b")])]))).toThrow(PrintError);
  expect(() => source(new Node("block-p", []))).toThrow(PrintError);
  expect(() => source(new Node("ref", [L("x"), new Node("block", [L("a")])]))).toThrow(PrintError);
});

test("the layout is drawn: iterations three ways, and blocks on lines or after `;`", () => {
  const loop = new Node("for", [new Node("iteration", [new Node("in", [L("i"), L("x")])]), new Node("block", [])]);
  expect(new Set([0, 1, 2].map((k) => source(loop, (top) => (top === 2 ? k : 0)).split("\n")[0]))).toEqual(new Set(["for i in x", "for i = x", "for i ∈ x"]));
  expect(source(new Node("block", [L("a"), L("b")]), (top) => (top === 1 ? 1 : 0))).toBe("begin\n    a; b\nend");
});

const tree = (form: string) =>
  fill(form, () => {
    throw new Error("a hole in a test's tree");
  });
const prints = (...cases: [string, string][]) => {
  for (const [form, want] of cases) expect([form, source(tree(form))]).toEqual([form, want]);
};
const refuses = (...forms: string[]) => {
  for (const form of forms) expect(() => source(tree(form)), form).toThrow(PrintError);
};

test("pairs bind below every other operator", () => {
  prints(
    ["(call-i (call-i a => b) < c)", "(a => b) < c"],
    ["(call-i a => (|| b c))", "a => b || c"],
    ["(call-i (call-i a => b) => c)", "(a => b) => c"],
    ["(|| z (call-i a => b))", "z || (a => b)"],
    ["(? (call-i a => b) y z)", "(a => b) ? y : z"],
    // A `?` before `=>` would take the pair into its last branch.
    ["(call-i (? a b c) => d)", "(a ? b : c) => d"],
    ["(if (call-i a => b) (block))", "if (a => b)\nend"],
    ["(while (call-i a => b) (block))", "while (a => b)\nend"],
    ["(call f (call-i a => b))", "f(a => b)"],
  );
});

test("strings", () => {
  prints(
    ['(string x " a")', '"$x a"'],
    ['(string x "a")', '"$(x)a"'],
    ['(string x "!")', '"$(x)!"'],
    ['(string x "é")', '"$(x)é"'],
    ["(string x y)", '"$x$y"'],
    ["(string (call-i a + b))", '"$(a + b)"'],
    ['(string (string "a"))', '"$("a")"'],
    ["(string (= a 1))", '"$(a = 1)"'],
    ["(string 1)", '"$(1)"'],
    // A string on the line before a statement would document it.
    ['(toplevel (string "s") q)', '"s"\n\nq\n'],
    ["(toplevel (toplevel-; a (string x)) q)", 'a; "$x"\n\nq\n'],
    ['(block (string "s") q)', 'begin\n    "s"\n\n    q\nend'],
  );
  // Two texts would be one, an unescaped `$` would interpolate, and a text alone isn't a tree.
  refuses('(string "a" "b")', '(string x "")', '(string "$x")', '(call f "a")', "(string (tuple a b))");
});

test("the subtype forms", () => {
  prints(
    ["(<: a b)", "a <: b"],
    ["(>: a (<: b c))", "a >: (b <: c)"],
    ["(comparison a <: b <: c)", "a <: b <: c"],
    ["(<:-pre a)", "<:a"],
    ["(call-i (>:-pre a) + b)", ">:a + b"],
    ["(<:-pre (call-i a ^ b))", "<:a ^ b"],
    ["(curly A (<:-pre B))", "A{<:B}"],
  );
  // `a <: b` reads as `(<: a b)`, `<:a` as `<:-pre` and `&a` as `&`.
  refuses("(call-i a <: b)", "(call-pre <: a)", "(call-pre & a)", "(call <: a b)");
});

test("what would join its neighbour is bracketed", () => {
  prints(
    ["(curly (call-i a + b) B)", "(a + b){B}"],
    ["(ref (if a (block)) 1)", "(if a\nend)[1]"],
    ["(call-i (return a) + z)", "(return a) + z"],
    ["(&& c (return x))", "c && (return x)"],
    ["(= x (return y))", "x = return y"],
    ["(vect (= a (return b)) c)", "[(a = return b), c]"],
    ["(call-i (break) + z)", "(break) + z"],
    ["(call-i (... a) => b)", "(a...) => b"],
    ["(call-i a => (... b))", "a => b..."],
    ["(juxtapose (call-i a + b) x)", "(a + b)x"],
    ["(call-i + * b)", "(+) * b"],
    ["(call f +)", "f(+)"],
    ["(call-i a => (= b c))", "a => (b = c)"],
  );
});

test("trees with no source", () => {
  refuses(
    // A bare tuple among a list's commas would be more of its items.
    "(vect (tuple a b))", "(curly A (tuple a b))", "(ref a (tuple b c))", "(let (block (tuple a b)) (block))",
    "(call-i (= (tuple a b) c) + d)",
    // A child too many would be dropped, or read as something else.
    "(= a b c)", "(|| a b c)", "(return a b)", "(if a (block) (block) (block))", "(tuple-p a)", "(tuple a)",
    // `f() = a` reads as `function-=`, and `x = a` as `=`.
    "(= (call f) a)", "(function-= x a)", "(function x (block))",
    // `1(z)` and `(&a)b` aren't what they look like, and `for outer in in x` has no end of its name.
    "(call 1 z)", "(juxtapose x y)", "(juxtapose (& a) b)", "(for (iteration (in (outer in) x)) (block))",
    "(call-i a : b c d)", "(call-i a --> b)", "(op= a < b)", "(call-pre - (... a))",
  );
  const leaves: [string, string | null][] = [
    ["end", "Identifier"], ["a b", "Identifier"], ["µ", "Identifier"], ["1.50", "Float"], ["-0", "Integer"],
    ["1.0e400", "Float"], ["0x1", "HexInt"], ["x", null],
  ];
  for (const [text, kind] of leaves) expect(() => source(new Leaf(text, kind)), text).toThrow(PrintError);
});

test("Python's repr of a source", () => {
  expect(pyRepr("a\n")).toBe("'a\\n'");
  expect(pyRepr("it's")).toBe('"it\'s"');
  expect(pyRepr("x ∈ y")).toBe("'x ∈ y'");
  expect(pyRepr("\u2028")).toBe("'\\u2028'");
});

test("the command line reads as argparse's", () => {
  expect(parseArgs([])).toEqual({ count: 2000, seed: 1, rattle: false, emit: false });
  expect(parseArgs(["--count", "5000", "--seed=7", "--rattle"])).toEqual({ count: 5000, seed: 7, rattle: true, emit: false });
  expect(parseArgs(["--count", "x"])).toBe("argument --count: invalid int value: 'x'");
  expect(parseArgs(["--se", "3"])).toEqual({ count: 2000, seed: 3, rattle: false, emit: false });
});
