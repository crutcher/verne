// Compare all the stops against the Core evaluator on exactly the same
// entries and heaps. Count only runs to completion in the cost table.
import { strict as assert } from "node:assert";
import { writeFileSync } from "node:fs";
import { type V, num, field, nil, equal } from "../melt/values";
import { input, tests } from "../melt/check";
import { type Bank, run, stats } from "../melt/counter";
import { fill, ended } from "../melt/baseline";
import { samples, result, type Method } from "../melt/samples";
import { execute, start } from "../melt/specialise";
import { cases, melt } from "./cases";
import { sink, pc } from "./sink";
import { drive } from "./run";

const n = Number(process.env.SAMPLES ?? 1000);
assert(Number.isSafeInteger(n) && n > 0);
const { root, methods } = cases();
tests();
const out = process.env.EVAL_WORK!;
const limit = 10000;
function measure(m: Method) {
  const { name, state } = m;
  const p = melt(root, m), plans = sink(p);
  const cache: Bank = new Map();
  assert(equal(run(root, input(m.boot), undefined, undefined, cache)!, state));
  const costs = stats();
  const totals = { name, n, checks: 0, moves: 0, old: 0, fast: 0, rebuild: 0, ops: 0 };
  const trips: Record<string, { count: number; moves: number; old: number; fast: number }> = {};
  const loop = ["sfield", "twice"].includes(name);
  let previous = state;
  for (const [i, xs] of samples(loop ? "s" : name, m.argc, n).entries()) {
    if (i % 4 === 0) previous = state;
    const s = fill(state, xs.map(num), previous.a, nil, field(previous, 1).b.a.b.a);
    const original = start(p, s), before: number[] = [];
    let current = s, last = 0;
    const stops = [s];
    while (!ended(current) || stops.length <= 50) {
      assert(stops.length <= limit);
      const next = run(root, input(current), undefined, undefined, cache)!;
      assert(next);
      if (!ended(current)) {
        const was = costs.ops;
        assert(equal(execute(original, costs)!, next));
        before.push(costs.ops - was);
        last++;
      } else assert(equal(next, current));
      stops.push(next);
      current = next;
    }
    if (name === "two_fields" || name === "twice") {
      const v = field(current, 9).b;
      assert.equal(v.a.n, 0n);
      assert.equal(v.b.a.a.n, 10n);
      const x = BigInt.asIntN(64, xs[0]);
      const expected = name === "two_fields" ? 2n * x + 2n : x > 0n ? x * (x + 1n) : 0n;
      assert.equal(field(v.b.a, 2).n, BigInt.asUintN(64, expected));
    } else result(loop ? "s" : name, xs, current);
    for (const budget of new Set([...Array.from({ length: 51 }, (_, j) => j), last, (i * 97) % last])) {
      const r = drive(p, plans, s, budget);
      assert(r.moves === Math.min(last, budget) && equal(r.state, stops[budget]),
        name + " " + xs + " at " + budget);
      totals.checks++;
    }
    let index = 0;
    const r = drive(p, plans, s, limit, (b, edge, cost) => {
      for (const c of edge.costs) assert.equal(c, before[index++]);
      const k = pc(b) + ">" + (ended(edge.to.tree) ? "end" : pc(edge.to)) + "/" + edge.costs.length;
      const row = trips[k] ??= { count: 0, moves: 0, old: 0, fast: 0 };
      row.count++;
      row.moves += edge.costs.length;
      row.old += edge.costs.reduce((a, b) => a + b);
      row.fast += cost;
    });
    assert(index === last && r.exact === 0 && r.moves === last && equal(r.state, current));
    totals.checks++;
    totals.moves += last;
    totals.old = costs.ops;
    totals.fast += r.fast;
    totals.rebuild += r.rebuild;
    totals.ops += r.ops;
    previous = current;
  }
  writeFileSync(out + "/" + name + ".json", JSON.stringify({ ...totals, trips }, null, 2) + "\n");
  const avg = (x: number) => (x / totals.moves).toFixed(3);
  console.log([name, totals.checks, totals.moves, avg(totals.old), avg(totals.fast), avg(totals.ops)].join("\t"));
  for (const [key, t] of Object.entries(trips)) {
    const mean = (cost: number) => (cost / t.count).toFixed(2);
    console.log("  " + key, t.count, mean(t.old), mean(t.fast));
  }
}
console.log("method\tchecks\tmoves\tbefore\tfast\tall");
for (const m of methods) if (process.argv.length === 2 || process.argv.includes(m.name)) measure(m);
