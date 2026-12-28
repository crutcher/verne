// Tests of lib/jtree.ts's forms and printer that jtree_check.test.ts and jtree_template.test.ts don't hold
// (ported from tools/python/jtree_test.py, #829): every conformance `.tree` file reads and writes back
// byte for byte (CorpusTest), the forms' reading and its errors (FormTest), and the printer's rules that
// were only in Python (SourceTest's prefix call on a tuple, for over several iterations, an assignment
// as a condition, splats, blocks, operators called by name, and what follows a number).
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { Leaf, Node, oneLine, PrintError, read, source, template, TreeError, treeLines, write, type Draw } from "../lib/jtree.ts";
import { ROOT } from "../lib/toolkit.ts";

/** Every `.tree` file under `dir`, sorted. */
function treeFiles(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...treeFiles(p));
    else if (e.name.endsWith(".tree")) out.push(p);
  }
  return out.sort();
}

test("every tree file round trips", () => {
  const files = treeFiles(join(ROOT, "tests/conformance/parse"));
  expect(files.length).toBeGreaterThan(300);
  for (const f of files) {
    const text = readFileSync(f, "utf8");
    const n = treeLines(text);
    const treeText = text.split("\n").slice(0, n).join("\n") + "\n";
    expect([relative(ROOT, f), write(read(text, false))]).toEqual([relative(ROOT, f), treeText]);
  }
});

const T = new Node("call-i", [new Leaf("x", "Identifier"), new Leaf("+", "Identifier"), new Leaf("1", "Integer")]);

test("write and read with kinds", () => {
  const text = "(call-i\n  x::Identifier\n  +::Identifier\n  1::Integer)\n";
  expect(write(T)).toBe(text);
  expect(read(text)).toEqual(T);
  expect(read(text, true)).toEqual(T);
});

test("one line is Julia's", () => {
  expect(oneLine(T)).toBe("(call-i x::Identifier +::Identifier 1::Integer)");
});

test("leaves with spaces and parentheses", () => {
  const t = new Node("toplevel", [new Node("var", [new Leaf("a b)", "Identifier")]), new Node("string", [new Leaf('"x)"', "String")])]);
  expect(read(write(t))).toEqual(t);
  // Without kinds the closers are still counted from the structure.
  const bare = new Node("toplevel", [new Node("var", [new Leaf("a b)")])]);
  expect(read(write(bare), false)).toEqual(bare);
});

test("an empty node and an operator leaf", () => {
  const t = new Node("toplevel", [new Node("tuple"), new Leaf("::", "Identifier"), new Node("block", [new Node("block")])]);
  expect(read(write(t))).toEqual(t);
});

test("diagnostics after the tree are left", () => {
  const text = "(toplevel\n  (error))\nerror\t1\t0\tunexpected\n";
  expect(read(text, false)).toEqual(new Node("toplevel", [new Node("error")]));
  expect(treeLines(text)).toBe(2);
});

test("errors", () => {
  expect(() => read("x\n")).toThrow(TreeError);
  expect(() => read("(a\n  b\n")).toThrow(TreeError);  // not closed
  expect(() => read("(a\n      b))\n")).toThrow(TreeError);  // skips a level
  expect(() => read("(a\n  b\n  c)\n", true)).toThrow(TreeError);  // a leaf without its kind
});

// ---- The printer (SourceTest's cases that only Python had)

const fill = (form: string) => template(form).fill();
const prints = (...cases: [string, string][]) => {
  for (const [form, want] of cases) expect([form, source(fill(form))]).toEqual([form, want]);
};
const refuses = (...forms: string[]) => {
  for (const form of forms) expect(() => source(fill(form)), form).toThrow(PrintError);
};
const L = (t: string) => new Leaf(t, "Identifier");

test("no source for a prefix call on a tuple", () => {
  expect(() => source(new Node("call-pre", [L("-"), new Node("tuple-p", [L("a"), L("b")])]))).toThrow(PrintError);
});

test("for over several iterations", () => {
  prints(
    ["(for (iteration (in i (call-i 1 : 3)) (in j x)) (block))", "for i in 1 : 3, j in x\nend"],
    ["(for (iteration (in (outer i) x)) (block i))", "for outer i in x\n    i\nend"],
    ["(for (iteration (in (tuple-p a b) x)) (block))", "for (a, b) in x\nend"],
    // What is iterated binds tighter than a comparison: `for i in a < b` is an error.
    ["(for (iteration (in i (call-i a < b))) (block))", "for i in (a < b)\nend"],
  );
  refuses("(for (iteration) (block))", "(for (iteration x) (block))");
});

test("an assignment as a condition", () => {
  prints(["(if (= x a) (block) (elseif (= x b) (block)))", "if (x = a)\nelseif (x = b)\nend"], ["(while (= x a) (block))", "while (x = a)\nend"]);
});

test("splats", () => {
  prints(
    ["(call f a (... b))", "f(a, b...)"],
    ["(call f (... (call-i a + b)))", "f(a + b...)"],
    ["(call f (... (call-i a < b)))", "f((a < b)...)"],
    ["(function-= (call f (= (::-i a Int) 3) (... (::-i b Int))) a)", "f(a::Int = 3, b::Int...) = a"],
  );
});

test("blocks", () => {
  prints(["(block-p a (= b 1))", "(a; b = 1)"], ["(block-p a)", "(a;)"], ["(call f (block (= x 1)))", "f(begin\n    x = 1\nend)"]);
  // Lines or `;`: the tree doesn't show which.
  const semi: Draw = (top) => (top === 1 ? 1 : 0);
  expect(source(fill("(block a b)"), semi)).toBe("begin\n    a; b\nend");
  // `begin` in an index is the first index, and `(;)` a tuple.
  refuses("(ref x (block a))", "(ref x (call f (block a)))", "(block-p)");
});

test("operators called by name", () => {
  prints(
    ["(call + a b)", "+(a, b)"],
    ["(call | a)", "|(a)"],
    ["(call - (... a))", "-(a...)"],
    ["(call f (& x))", "f(&x)"],
    // `-%` and `<|` are operators of their own.
    ["(call-pre - (call % a))", "-(%(a))"],
  );
  refuses("(call + a)", "(call & a b)");
  expect(source(fill("(comparison a < (call | b) == c)"), (top) => (top === 1 ? 1 : 0))).toBe("a < |(b)==c");
});

test("what follows a number", () => {
  prints(
    ["(juxtapose 2 x)", "2x"],
    ["(juxtapose 3 5)", "3(5)"],
    ["(juxtapose 2 (call f x))", "2f(x)"],
    ["(juxtapose 0 x)", "0(x)"],
    ["(juxtapose 3 e)", "3(e)"],
    ["(juxtapose 3 f0)", "3(f0)"],
    ["(juxtapose 3 true)", "3(true)"],
    ["(juxtapose 3 (call | a))", "3(|(a))"],
  );
});
