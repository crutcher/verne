// Read the program prefix of checker/input.ts, after bench has accepted the file.
// Number literals can exceed u64. Only row numbers and tags go through Number.
import { strict as check } from "node:assert";
import { readFileSync } from "node:fs";

export const ops = ["addN", "subN", "mulN", "divN", "modN", "powN", "maxN", "minN", "xorN", "andN", "orN", "logN", "cmpN"];
export type Word = number | bigint;
export type Body =
  | { tag: "leave" }
  | { tag: "equal"; tree: string; regs: number[]; dest: number; value: number; rest: Body }
  | { tag: "jump"; cost: number; to: number; args: Word[] }
  | { tag: "down"; a: number; r: number; zero: Body; succ: Body }
  | { tag: "arith"; r: number; op: string; a: Word; b: Word; rest: Body };
export type Block = { state: number; width: number; body: Body };

export function read(path: string): Block[] {
  const lines = readFileSync(path, "utf8").split("\n");
  let at = 0;
  const next = () => lines[at++];
  const codes = Number(next());
  at += codes;
  const values = Array.from({ length: Number(next()) }, next);
  next(); // The term of the watched step.
  next(); // Quiet input.
  const trees = Array.from({ length: Number(next()) }, () => next().split(" ").map(Number));
  function block(): Block {
    const row = next().split(" ").map(Number);
    let i = 0;
    function take() {
      const n = row[i++];
      check(Number.isSafeInteger(n) && n >= 0);
      return n;
    }
    const state = take();
    check.equal(take(), 0, "expect no premises");
    const regs = new Set<number>(), any = new Set<number>(), seen = new Set<number>();
    function visit(j: number) {
      if (seen.has(j)) return;
      seen.add(j);
      const [tag, x, y] = trees[j];
      if (tag === 1) regs.add(x);
      if (tag === 2) any.add(x);
      if (tag === 3) visit(x);
      if (tag >= 3) visit(y);
    }
    visit(state);
    check.deepEqual([...any], [0], "expect one heap");
    check.deepEqual([...regs], Array.from({ length: regs.size }, (_, r) => r));
    function word(): Word {
      const tag = take(), j = take();
      if (tag === 1) return j;
      check.equal(tag, 0);
      const [k, x] = values[j].split(" ");
      check.equal(k, "0");
      return BigInt(x);
    }
    function body(): Body {
      switch (take()) {
        case 0: return { tag: "leave" };
        case 1: {
          const cost = take(), to = take(), args = Array.from({ length: take() }, word);
          check(cost > 0 && args[0] === 0, "jump must progress and preserve allocation count");
          check.equal(take(), 1);
          check.deepEqual(trees[take()], [2, 0], "jump must preserve heap");
          return { tag: "jump", cost, to, args };
        }
        case 2: return { tag: "down", a: take(), r: take(), zero: body(), succ: body() };
        case 3: return { tag: "arith", r: take(), op: ops[take()], a: word(), b: word(), rest: body() };
        case 4: {
          // Keep the complete comparison tree in the contract. The proof
          // will check whether the two word leaves suffice for equality.
          const dest = take();
          check.equal(take(), 3, "only textEq is supported");
          const operands: number[] = [];
          function constant(j: number): string {
            const [k,a,b] = values[j].split(" ");
            if (k === "0") return "(C.num "+a+")";
            check.equal(k,"1");
            return "(C.pair " + constant(Number(a)) + " " + constant(Number(b)) + ")";
          }
          function tree(j: number): string {
            const [k,a,b] = trees[j];
            if (k === 0) return "(known " + constant(a) + ")";
            if (k === 1) { operands.push(a); return "(nat " + a + ")"; }
            check.equal(k, 3);
            return "(pair " + tree(a) + " " + tree(b) + ")";
          }
          const t = tree(take());
          check.equal(operands.length,2);
          check.equal(take(),6);
          check.equal(take(),dest);
          return { tag:"equal", tree:t, regs:operands, dest, value:take(), rest:body() };
        }
        default: throw Error("tree operation in body");
      }
    }
    const b = body();
    check.equal(i, row.length);
    return { state, width: regs.size - 1, body: b };
  }
  return Array.from({ length: Number(next()) }, block);
}
