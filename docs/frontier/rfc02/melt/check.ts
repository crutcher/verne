// Expected answers and fuel boundaries from prefix/src/tests.rt and
// writing.ts. No call here uses the specialiser.
import { strict as assert } from "node:assert";
import { Op, type V, code, loadCode, loadData, num, zero, one, pair, cons, nil, equal, field } from "./values";
import { methods, term } from "./prepare";
import { run, stats, markTables } from "./counter";
export const input = (s: V) => pair(pair(zero, nil), s);
export const stack = (s: V) => field(s, 6).b.a.b.a;
export function tests() {
  const id = code(Op.Id), l = code(Op.Left), r = code(Op.Right), e = pair(one, num(23));
  const fork = code(Op.Fork, 0, l, r);
  function check(c: typeof id, x: V, fuel: number, y: V) {
    assert.equal(run(c, x, stats(), fuel - 1), undefined);
    assert(equal(run(c, x, stats(), fuel)!, y));
  }
  check(code(Op.Seq, 0, id, r), e, 3, e.b);
  check(fork, e, 3, e);
  assert.equal(run(fork, num(5), stats(), 10), undefined);
  check(code(Op.Applied, 0, code(Op.Lam, 0, r), id), e, 4, e);
  const split = code(Op.Split, 0, code(Op.Lit, 7), code(Op.Split, 0, code(Op.Lit, 8), l));
  check(split, pair(one, num(9)), 4, num(8));
  check(split, pair(num(4), num(9)), 4, num(2));
  const inner = code(Op.Memo, 0, id), m = pair(one, num(5));
  check(code(Op.Memo, 0, code(Op.Seq, 0, inner, inner)), m, 9, m);
  const index = code(Op.Attempt, 0, undefined, r), xs = pair(zero, cons(num(42), nil));
  check(index, pair(xs, zero), 3, pair(one, num(42)));
  check(index, pair(xs, one), 3, nil);
  const wide = num(1n << 64n);
  check(index, pair(xs, wide), 4, wide);
  const expected = [3,1,84,2,0,9,24,1,0,5,25,17,4,0,24,8,15,2,22,2,6,7,8]
    .reduceRight((t, n) => cons(num(n), t), nil);
  assert(equal(run(loadCode(term + "/code").root, zero)!, expected));
}
export function entries(path: string) {
  let xs = loadData(path);
  return methods.map(m => {
    const boot = xs.a.a, state = xs.a.b;
    xs = xs.b;
    markTables(boot);
    assert.equal(field(stack(state).b.a, 1).n, 1n);
    return { ...m, boot, state };
  });
}
if (import.meta.main) {
  tests();
  const { root, size } = loadCode(term + "/step");
  console.log("Examples passed. Shared step", size);
  for (const { boot, state, name } of entries(process.argv[2])) {
    const t = stats();
    const result = run(root, input(boot), t);
    assert(result && equal(result, state), name + " dispatch");
    assert(t.defs > 0);
    const next = stats();
    assert(run(root, input(state), next));
    console.log(name, JSON.stringify(t), JSON.stringify(next));
  }
}
