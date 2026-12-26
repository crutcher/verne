// Tests of tools/typescript/src/ops_keys.ts (#1766): tests of an operation by number rewritten by key, in
// code, spec and proofs; what isn't an operation left alone; a second run changing nothing.
import { expect, test } from "bun:test";
import { keysOf, rewriteCode, rewriteProof, rewriteSpec } from "./ops_keys.ts";

const keys = keysOf(
  [
    "key\tname\tkind\tprints\tnothrow\tmin\tmax\tflags",
    "plus\t+\top\tfalse\tfalse\t1\t-\tfuzz",
    "minus\t-\top\tfalse\tfalse\t1\t2\tfuzz",
    "div_sign\t÷\t=minus\tfalse\tfalse\t2\t2\tfuzz",
    "lt\t<\top\tfalse\tfalse\t2\t2\t-",
    "gt\t>\top\tfalse\tfalse\t2\t2\t-",
    "add_float\tadd_float\tintrinsic\tfalse\tfalse\t2\t2\t-",
    "",
  ].join("\n"),
);

test("code: equality, ranges and the intrinsics' base", () => {
  const before = [
    "fn f(o: u64) -> bool {",
    "    if (o == 1) | (o == 2) {",
    "        o == 3",
    "    } else if (3 <= o) & (o <= 4) {",
    "        o >= 1000",
    "    } else {",
    "        o == 0",
    "    }",
    "}",
  ].join("\n");
  const after = rewriteCode(before, keys);
  expect(after).toContain("if ops::is_plus(o) | ops::is_minus(o) {");
  expect(after).toContain("        ops::is_lt(o)");
  expect(after).toContain("(ops::OP_LT <= o) & (o <= ops::OP_GT)");
  expect(after).toContain("o >= ops::INTRINSIC_BASE");
  expect(after).toContain("        o == 0");
  expect(rewriteCode(after, keys)).toBe(after);
});

test("code: an intrinsic's index and other variables stay", () => {
  const text = ["fn float1(o: u64, a: f64) -> f64 {", "    if o == 4 { a } else { a }", "}", "fn g(k: u64) -> bool {", "    k == 3", "}"].join("\n");
  expect(rewriteCode(text, keys)).toBe(text);
});

test("code: a number that is no operation's is an error", () => {
  expect(() => rewriteCode("fn f(o: u64) -> bool { o == 9 }", keys, "x.rt")).toThrow("x.rt: 9 is no operation's number");
});

test("spec: o, op_of name, and an _op definition's k", () => {
  const before = [
    "abbrev pub call : List ℕ → ℕ",
    "call name = cond (eqb (op_of name) 1) 0 (cond (leb 3 (op_of name) && leb (op_of name) 4) 1 2)",
    "",
    "abbrev pub text_op : ℕ → Bool",
    "text_op k = eqb k 2",
    "  || (leb 3 k && leb k 4)",
    "",
    "abbrev pub other : ℕ → Bool",
    "other k = eqb k 2 || eqb o 2 || ltb 1000 o",
    "",
    "abbrev pub float2 : ℕ → Bool",
    "float2 o = eqb o 2",
  ].join("\n");
  const after = rewriteSpec(before, keys);
  expect(after).toContain("cond (ops.is_plus (op_of name)) 0 (cond (leb ops.OP_LT (op_of name) && leb (op_of name) ops.OP_GT) 1 2)");
  expect(after).toContain("text_op k = ops.is_minus k");
  expect(after).toContain("  || (leb ops.OP_LT k && leb k ops.OP_GT)");
  expect(after).toContain("other k = eqb k 2 || ops.is_minus o || ltb ops.INTRINSIC_BASE o");
  expect(after).toContain("float2 o = eqb o 2");
  expect(rewriteSpec(after, keys)).toBe(after);
});

test("proofs: steps named after a number, by key", () => {
  const before = "pub builtins-call_inner-returns-then-o-eq3 known = grind (known.if-o-eq0.is, known.if-o-eq3.is, known.if-len-eq2.is)";
  expect(rewriteProof(before, keys)).toBe("pub builtins-call_inner-returns-then-is_lt known = grind (known.if-o-eq0.is, known.if-is_lt.is, known.if-len-eq2.is)");
});

test("proofs: call_inner's steps named by place, by what they test, once", () => {
  const before = [
    "from Rattle.eval.crate.needs use builtins-call_inner-returns-then-o-o-goal, builtins-call_inner-returns-then-o-o-2-goal, builtins-listed_rest-returns-then-o-o-goal",
    "pub builtins-call_inner-returns-then-o-o-3 {𝓁} : builtins-call_inner-returns-then-o-o-3-goal {𝓁}",
    "builtins-call_inner-returns-then-o-o-3 known = grind (known.if-o-o.is, known.if-o-o-2.is, known.if-o-o-3.is)",
    "pub builtins-listed_rest-returns {𝓁} : builtins-listed_rest-returns-goal {𝓁}",
    "builtins-listed_rest-returns known = grind (known.if-o-o.is)",
  ].join("\n");
  const after = rewriteProof(before, keys);
  expect(after).toBe(
    [
      "from Rattle.eval.crate.needs use builtins-call_inner-returns-then-is_println-is_print-goal, builtins-call_inner-returns-then-widths_op-goal, builtins-listed_rest-returns-then-o-o-goal",
      "pub builtins-call_inner-returns-then-conversion_op {𝓁} : builtins-call_inner-returns-then-conversion_op-goal {𝓁}",
      "builtins-call_inner-returns-then-conversion_op known = grind (known.if-is_println-is_print.is, known.if-widths_op.is, known.if-conversion_op.is)",
      "pub builtins-listed_rest-returns {𝓁} : builtins-listed_rest-returns-goal {𝓁}",
      "builtins-listed_rest-returns known = grind (known.if-o-o.is)",
    ].join("\n"),
  );
  expect(rewriteProof(after, keys)).toBe(after);
});
