// Long runs. The tables use at most 23 rounds, so stop some much longer ones at budgets drawn at random,
// and hold the result against the melted graph, one move at a time.
//   bun long.ts          every method here;   bun long.ts rattle   the compiled sum too, each of the first 4,200 stops
import { strict as assert } from "node:assert";
import { num, nil, equal } from "../melt/values";
import { stats } from "../melt/counter";
import { fill, ended } from "../melt/baseline";
import { execute, start } from "../melt/specialise";
import { cases, melt } from "./cases";
import { sink } from "./sink";
import { drive } from "./run";

const inputs: Record<string, bigint[]> = { s: [900n], gcds: [1n, 700n], pairs: [35n], per_round: [150n], sfield: [250n],
  twice: [500n], two_boxes: [5n], two_fields: [5n] };
const { root, methods } = cases();
let seed = 7;
const random = () => seed = seed * 48271 % 2147483647;
for (const m of methods) {
  const p = melt(root, m), plans = sink(p), s = fill(m.state, inputs[m.name].map(num), m.state.a, nil);
  const stops = [s], cursor = start(p, s), cost = stats();
  while (!ended(stops.at(-1)!)) stops.push(execute(cursor, cost)!);
  const last = stops.length - 1;
  const budgets = [last - 1, last, last + 1, last + 1000, ...Array.from({ length: 300 }, () => random() % (last + 1))];
  for (const budget of budgets) {
    const r = drive(p, plans, s, budget);
    assert(r.moves === Math.min(last, budget) && equal(r.state, stops[Math.min(last, budget)]), m.name + " at " + budget);
  }
  console.log(m.name, inputs[m.name].join(), last, "moves,", budgets.length, "budgets agree");
}
if (process.argv[2] === "rattle") {
  const { emit, decode } = await import("./print");
  const { constants, m } = emit(), n = 170n, count = 4200;
  const out = Bun.spawnSync([process.env.EVAL_WORK + "/calls", "dump", String(n), String(count)], { maxBuffer: 256 << 20 });
  assert(out.success);
  const p = melt(root, m), s = fill(m.state, [num(n)], m.state.a, nil), cursor = start(p, s), cost = stats();
  let state = s, last = 0;
  for (const [k, row] of out.stdout.toString().trim().split("\n").entries()) {
    assert(equal(decode(row, constants), state), "Rattle stop " + k);
    if (!ended(state)) { state = execute(cursor, cost)!; last++; }
  }
  console.log("Rattle: s", n, count, "stops agree, over after", last, "moves");
}
