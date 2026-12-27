// Compile the first round's small set of scalar operations. Numbers in
// this file are register names. Bigints are immediate operands.
import { strict as assert } from "node:assert";
import { type V, Kind, calc } from "../melt/values";

export type Arg = number | bigint;
export type Bin = { op: "add" | "sub" | "eq" | "lt" | "signed" | "cmp" | "plus" | "minus"; a: Expr; b: Expr };
export type Expr = Arg | Bin;
export type Tree = V | Expr | { heap: number } | { a: Tree; b: Tree };
export const width = 1n << 64n, sign = width >> 1n;

function binary(op: Bin["op"], a: Expr, b: Expr): Expr {
  if (op === "add" && (a === 0n || b === 0n)) return a === 0n ? b : a;
  return { op, a, b };
}
export function scalar(v: Tree): Expr {
  if (typeof v !== "object" || "op" in v) return v;
  assert("k" in v && v.k === Kind.Num);
  return v.n;
}
export function parts(v: Tree) {
  assert(typeof v === "object" && !("op" in v) && "a" in v && (!("k" in v) || v.k === Kind.Pair));
  return v;
}
const is = (x: Expr, op: Bin["op"]): x is Bin => typeof x === "object" && x.op === op;

// A remainder after a sum or difference asks for wrapping arithmetic.
// Keep a natural sum distinct until we have seen its consumer.
export function prim(i: number, a: Expr, b: Expr): Expr {
  if (typeof a === "bigint" && typeof b === "bigint") return calc(i, a, b);
  if (i === 0) return binary("plus", a, b);
  if (i === 1 && a === width) return binary("minus", a, b);
  if (i === 12) return binary("cmp", a, b);
  assert(i === 4 && b === width);
  if (is(a, "plus") && is(a.b, "minus")) return binary("sub", a.a, a.b.b);
  assert(is(a, "plus"));
  return binary("add", a.a, a.b);
}

// textEq traverses the two lists, comparing just the numeric heads.
// The two fixed encodings may differ at only one unknown position.
export function textEq(arg: Tree): Expr {
  let x = parts(parts(arg).a).b, y = parts(arg).b;
  let test: Expr = 1n;
  const end = (v: Tree) => typeof v === "object" && "k" in v && v.k === Kind.Num;
  for (;;) {
    const l = parts(x).b, r = parts(y).b;
    if (end(l) || end(r)) {
      assert(end(l) && end(r));
      return test;
    }
    const a = scalar(parts(l).a), b = scalar(parts(r).a);
    if (a !== b) {
      assert(test === 1n);
      test = binary("eq", a, b);
    }
    x = parts(l).b;
    y = parts(r).b;
  }
}

// cmp(1 + biased(x), biased(y)) in arms 0 and 1 means signed x < y.
// The successor is a natural, even when its argument is the largest word.
export function less(c: Bin): Expr {
  const unbias = (x: Expr) => typeof x === "bigint" ? x ^ sign :
    is(x, "add") && x.b === sign ? x.a : undefined;
  const a = typeof c.a === "bigint" && c.a > 0n ? c.a - 1n :
    is(c.a, "plus") && c.a.b === 1n ? c.a.a : undefined;
  assert(a !== undefined);
  const x = unbias(a), y = unbias(c.b);
  if (x !== undefined && y !== undefined) return binary("signed", x, y);
  return binary("lt", a, c.b);
}
