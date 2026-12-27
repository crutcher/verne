// Replay the same entries, arguments and callers as melt/measure.ts.
// A second pass can stop just before handoff. Resume from that actual state.
import { strict as assert } from "node:assert";
import { writeFileSync } from "node:fs";
import { type V, type Code, field, nil, zero, equal, loadCode } from "../melt/values";
import { type Type, instantiate, argumentsOf, items } from "../melt/entry";
import { stack, input, entries, tests } from "../melt/check";
import { term } from "../melt/prepare";
import { stats, run, type Bank } from "../melt/counter";
import { samples, nested, result } from "../melt/samples";
import { ended } from "../melt/baseline";
import { compile, inspect, caught } from "../melt/measure";
import { start, execute } from "../melt/specialise";
import { sink } from "../melt-sink/sink";
import { drive } from "../melt-sink/run";
import { indices, sample } from "./cases";

const out = process.env.EVAL_WORK!;
const limit = 10000;

function draw(ts: Type[], n: number) {
  const words = [1n, 2n, 0n, 3n, 4n, 7n, 5n, 6n];
  const lengths = [2, 0, 1, 4, 3, 1, 0, 2];
  return ts.map((t, i) => {
    if (t === "Bool") return BigInt(n % 2);
    if (t === "Char") return BigInt(32 + n) << 24n;
    if (t === "Vector") return Array.from({ length: lengths[(n + 2 * i) % 8] },
      (_, j) => BigInt.asUintN(64, BigInt(4 + i - j * 7)));
    return words[(n + i) % 8];
  });
}

function measure(root: Code, index: number) {
  const { state, name, fn, ts } = sample(root, index);
  const { p, kinds } = compile(root, state, ts, false, "after");
  assert(!inspect(p).first && kinds.handoff);
  let plans: ReturnType<typeof sink> | undefined, refusal = "";
  try { plans = sink(p); }
  catch (e) {
    if (!(e instanceof Error && e.message.startsWith("conditional handoff"))) throw e;
    refusal = e.message;
  }
  const bank: Bank = new Map(), replay: Bank = new Map();
  const old = index < 10 ? entries(process.env.STARTS!)[index] : undefined;
  const tail = old && stack(nested(old, root, bank)).b.b;
  const data = old ? samples(name, ts.length, Number(process.env.SAMPLES ?? 1000)) :
    Array.from({ length: 8 }, (_, n) => draw(ts, n));
  const totals = { index, name, refusal, calls: data.length, checks: 0, moves: 0, before: 0,
    fast: 0, rebuild: 0, after: 0, throws: 0, writes: 0 };
  let previous = state;
  for (const [i, xs] of data.entries()) {
    if (i % 4 === 0) previous = state;
    const { args, heap } = argumentsOf(previous, ts, xs, i % 3 === 0, 100000 + i * 100);
    const made = old ? field(previous, 1).b.a.b.a : zero;
    const plain = instantiate(state, args, heap, nil, made);
    const caller = tail ? instantiate(state, args, heap, tail, made) : caught(root, plain, fn, args, bank);
    for (const entry of [plain, caller]) {
      const c = start(p, entry), cost = stats();
      const height = items(stack(entry)).length;
      assert(!c.declined);
      let s = entry, actual = s, k = 0;
      const path: number[] = [];
      for (;;) {
        assert(k < limit);
        const before = cost.ops, next = execute(c, cost);
        if (!next) break;
        path.push(cost.ops - before);
        s = run(root, input(s), undefined, undefined, bank)!;
        assert(s && !ended(s) && items(stack(s)).length >= height && equal(next, s));
        if (plans) {
          const r = drive(p, plans, entry, k + 1);
          assert(r.moves === k + 1 && equal(s, r.state), name + " at " + (k + 1));
        }
        k++;
      }
      assert(c.handoff && !cost.code && !cost.defs);
      actual = s;
      if (plans) {
        const z = drive(p, plans, entry, 0);
        assert(!z.moves && equal(z.state, entry));
        let at = 0, writes = 0;
        const r = drive(p, plans, entry, limit, (_, edge) => {
          for (const n of edge.costs) assert.equal(n, path[at++]);
          writes += edge.ops.filter(l => l.op === "put").length;
        });
        assert(at === k && r.moves === k && !r.exact && r.handoff === c.handoff && equal(r.state, s));
        actual = r.state;
        if (entry === plain) {
          totals.writes += writes;
          totals.fast += r.fast;
          totals.rebuild += r.rebuild;
          totals.after += r.ops;
        }
      }
      if (entry === plain) {
        totals.moves += k;
        totals.before += path.reduce((a, b) => a + b, 0);
        totals.throws += +(c.handoff === "throw");
      }
      totals.checks += k + 1;
      do {
        const delivery = k === path.length;
        assert(++k <= limit);
        s = run(root, input(s), undefined, undefined, bank)!;
        actual = run(root, input(actual), undefined, undefined, replay)!;
        assert(s && actual && equal(s, actual));
        if (delivery) {
          if (entry === plain) {
            assert(ended(s));
            assert.equal(field(s, 9).b.a.n, c.handoff === "return" ? 0n : 2n);
          } else assert(ended(s) || items(stack(s)).length < height);
        }
        totals.checks++;
      } while (k < 50 || !ended(s));
      if (entry === plain && old) {
        result(name, xs as bigint[], s);
        previous = s;
      }
    }
  }
  return totals;
}

if (import.meta.main) {
  const { root } = loadCode(term + "/step");
  tests();
  for (const i of process.argv.length > 2 ? process.argv.slice(2).map(Number) : indices) {
    const r = measure(root, i);
    console.log(JSON.stringify(r));
    writeFileSync(out + "/count-" + i + ".json", JSON.stringify(r) + "\n");
  }
}
