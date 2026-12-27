// Exercise the recording policy on an independent call with a known
// nested comparison. This is the control 's' in melt, outside the lot.
import { strict as assert } from "node:assert";
import { entries, input } from "../melt/check";
import { loadCode, equal, zero } from "../melt/values";
import { term } from "../melt/prepare";
import { run, stats } from "../melt/counter";
import { instantiate, argumentsOf, list } from "../melt/entry";
import { specialise } from "../melt-proved/emit";
import { parseStep, wire } from "../melt-proved/input";
import { enter, step } from "../melt-proved/run";
import { candidate, nested } from "./graphs";

const { root } = loadCode(term + "/step");
const { state } = entries(process.env.STARTS!)[0];
const { args, heap } = argumentsOf(state, ["Int64"], [5n]);
let s = instantiate(state, args, heap, list([]), zero);
const p = specialise(root, s, ["Int64"]);
assert(wire(p).data === wire(p, parseStep()).data, "cached step must preserve every wire byte");
const c = candidate(root, s, true);
assert(c.graph && c.trial.full?.accepted && c.trial.cut?.accepted);
const cursor = enter(c.graph.blocks[0], s, c.graph.bounded);
let moves = 0, cut = -1;
const meter = stats();
for (;;) {
  if (nested(cursor.block) && cut < 0) cut = moves;
  const jump = step(cursor, meter);
  if (!jump.state) { assert.equal(jump.why, "return"); break; }
  const next = run(root, input(s));
  assert(next && equal(next, jump.state));
  s = next;
  assert(++moves < 1000);
}
assert(cut > 0 && moves > cut);
console.log({ moves, cut, trial: c.trial });
