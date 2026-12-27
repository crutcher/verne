// The original eight examples miss base ten. Exercise it explicitly,
// including a second valid heap with different exported words. Test
// both taken and skipped multiplies on several trips around a loop.
import { strict as assert } from "node:assert";
import { type V, field, loadCode, loadData, nil, num, zero, pair, equal } from "./values";
import { term } from "./prepare";
import { lot } from "./draw";
import { compile, inspect } from "./measure";
import { dispatch, exported } from "./pool";
import { instantiate, items, list, set, some, value } from "./entry";
import { execute, start } from "./specialise";
import { run, stats, type Bank } from "./counter";
import { input } from "./check";
import { ended } from "./baseline";

const root = loadCode(term + "/step").root;
function test(rank: number) {
  const row = lot()[rank - 1], bank: Bank = new Map();
  const boot = loadData(process.env.IMAGES + "/" + row.suite);
  const f = exported(row.suite, boot).entries.get(row.object)!.f!;
  const state = dispatch(root, boot, f, row.ts, bank).state;
  const { p } = compile(root, state, row.ts, false, "numeric");
  assert(!inspect(p).first);
  function check(x: bigint, y: bigint, heap: V) {
    const args = [x, y].map(n => value("Int64", num(BigInt.asUintN(64, n))));
    let s = instantiate(state, args, heap, nil, zero);
    const cursor = start(p, s);
    assert(!cursor.declined);
    const cost = stats();
    for (let k = 0; k < 10000; k++) {
      const next = run(root, input(s), undefined, undefined, bank)!;
      const got = execute(cursor, cost);
      if (ended(next)) {
        assert(!got && cursor.handoff === "return");
        assert.equal(field(next, 9).b.a.n, 0n);
        const answer = field(field(next, 9).b.b.a, 2).n;
        console.log(row.rank, x, y, k, "moves", answer);
        return answer;
      }
      assert(got && equal(got, next));
      s = next;
    }
    throw Error("move limit");
  }
  if (rank === 7) {
    for (const n of [0n, 7n, 12n, 31n]) assert.equal(check(-2n, n, state.a), BigInt.asUintN(64, (-2n) ** n));
    return;
  }
  for (const n of [9n, 10n, 99n, 100n]) assert.equal(check(n, 10n, state.a), BigInt(n.toString().length));
  // In this image, object 720 is the UInt64 store of powers_of_ten.
  const rows = items(state.a);
  const i = rows.findIndex(r => r.a.a.n === 0n && r.a.b.n === 720n);
  const r = rows[i], cells = items(field(r.b, 3));
  assert(equal(cells[1], some(value("UInt64", num(10)))));
  cells[1] = some(value("UInt64", num(11)));
  rows[i] = pair(r.a, set(r.b, 3, list(cells)));
  assert.equal(check(10n, 10n, list(rows)), 1n);
}
const rank = Number(process.argv[2]);
assert(rank === 7 || rank === 10, "Choose old rank 7 or 10");
test(rank);
