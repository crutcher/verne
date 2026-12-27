// Nodes of the two shared trees in machine.Core. Code rows come from
// one-evaluator/graph.ts, which interns by constructor and child numbers.
import { Graph } from "../one-evaluator/graph";

export const enum Op {
  Lit, Id, Left, Right, Seq, Fork, Lam, Call, Split, Fix, Prim, Attempt, Access, Applied, Closed, Memo,
}
export type Code = { op: Op; i: number; p: Code; q: Code; lit: V; id: number };
// Graph interns by constructor and operands. Reading a small reference
// term in the same graph identifies a subterm only on an exact match.
const forms = new WeakMap<Code, string>();
export const form = (c: Code) => forms.get(c);
export function code(op: Op, i = 0, p?: Code, q?: Code, id = -1): Code {
  return { op, i, p: p!, q: q!, lit: num(i), id };
}

// Only pairs have a and b. A closure has code c and saved value a.
// 'open' propagates through values during symbolic execution.
export const enum Kind { Num, Pair, Clos }
export interface V {
  k: Kind; n: bigint; a: V; b: V; c: Code; open: boolean;
  mark: number;
}
export const num = (n: bigint | number) => ({ k: Kind.Num, n: BigInt(n), open: false, mark: 0 }) as V;
export const zero = num(0), one = num(1);
export const pair = (a: V, b: V) => ({ k: Kind.Pair, a, b, open: a.open || b.open, mark: 0 }) as V;
export const clos = (c: Code, a: V) => ({ k: Kind.Clos, c, a, open: a.open, mark: 0 }) as V;
export const nil = pair(zero, zero);
export const cons = (x: V, xs: V) => pair(one, pair(x, xs));
export const isPair = (x: V) => x.k === Kind.Pair;
export function field(x: V, index: number): V {
  while (index-- > 0) x = x.b;
  return x.a;
}

export function loadCode(path: string) {
  const g = new Graph();
  const root = g.codeId(path);
  const nodes: Code[] = [];
  for (const row of g.code) {
    const [op, i = "0", j = "0"] = row.split(" ");
    const x = code(+op, +i, nodes[+i], nodes[+j], nodes.length);
    if (x.op === Op.Lit) x.lit = num(BigInt(i));
    nodes.push(x);
  }
  if (path.endsWith("/step") || path.startsWith(import.meta.dir + "/forms/")) {
    for (const name of ["reference", "quotient", "remainder", "replace", "fill", "each", "nth", "size", "trailing", "number"]) {
      const ref = g.codeId(import.meta.dir + "/forms/" + name);
      if (ref >= nodes.length) continue;
      const c = nodes[ref];
      if (name === "nth" && (c.op !== Op.Lam || c.p.op !== Op.Lam ||
          c.p.p.op !== Op.Attempt || c.p.p.i !== 0)) throw Error("unexpected list lookup");
      forms.set(name === "nth" ? c.p.p : c, name);
    }
  }
  return { root: nodes[root], size: nodes.length };
}

export function loadData(path: string) {
  const g = new Graph();
  const root = g.read(path);
  if (root.kind !== "V" || g.code.length) throw Error("Expected plain data");
  const nodes: V[] = [];
  for (const row of g.data) {
    const [tag, x, y] = row.split(" ");
    nodes.push(tag === "0" ? num(BigInt(x)) : pair(nodes[+x], nodes[+y]));
  }
  return nodes[root.n];
}

export function equal(x: V, y: V, depth = Infinity): boolean {
  if (x === y) return true;
  if (depth <= 0 || x.k !== y.k) return false;
  if (x.k === Kind.Num) return x.n === y.n;
  if (x.k === Kind.Clos) return x.c === y.c && equal(x.a, y.a, depth - 1);
  return equal(x.a, y.a, depth - 1) && equal(x.b, y.b, depth - 1);
}

export function calc(op: number, a: bigint, b: bigint) {
  switch (op) {
    case 0: return a + b;
    case 1: return a < b ? 0n : a - b;
    case 2: return a * b;
    case 3: return b === 0n ? 0n : a / b;
    case 4: return b === 0n ? a : a % b;
    case 5: if (b > 4096n) throw Error("power limit"); return a ** b;
    case 6: return a < b ? b : a;
    case 7: return a < b ? a : b;
    case 8: return a ^ b;
    case 9: return a & b;
    case 10: return a | b;
    case 11: return BigInt(a.toString(2).length - 1);
    case 12: return a < b ? 0n : a === b ? 1n : 2n;
    default: throw Error("unknown arithmetic");
  }
}
