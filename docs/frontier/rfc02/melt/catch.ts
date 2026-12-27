// Check a throw into a real handler with a sentinel result. No method
// of the draw is used by this test.
import { strict as assert } from "node:assert";
import { entries, input, stack } from "./check";
import { caught, compile } from "./measure";
import { prefix } from "./prefix";
import { callers, specialise } from "./specialise";
import { loadCode, num, field, zero, nil, equal, cons, pair } from "./values";
import { instantiate, items, set, value } from "./entry";
import { term } from "./prepare";
import { run } from "./counter";
import { ended } from "./baseline";

const { root } = loadCode(term + "/step");
const { boot, state } = entries(process.env.STARTS!).find(x => x.name === "raise_word")!;
const fn = field(field(field(boot, 6).b.a.b, 1), 1);
const args = [value("Int64", num(7))];
const initial = instantiate(state, args, state.a, nil, zero);
const s = caught(root, initial, fn, args, new Map());
const graph = compile(root, state, ["Int64"]).p;
let ref = run(root, input(s))!;
for (const budget of [0, 1, 2, 50]) {
  const stop = prefix(graph, s, budget);
  assert.equal(stop.moves, Math.min(budget, 1));
  assert.equal(stop.why, budget <= 1 ? "budget" : "throw");
  assert(equal(stop.state, budget === 0 ? s : ref));
}
ref = run(root, input(ref))!;
assert.equal(field(stack(ref).b.a, 1).n, 5n);
const c = field(field(ref, 6).b.a.b, 2).b.a;
assert.equal(items(field(c, 1)).length, 2);
assert(equal(c.a, args[0]));
for (let i = 0; i < 2; i++) ref = run(root, input(ref))!;
assert(ended(ref) && equal(field(ref, 9).b.b.a, value("Int64", num(77))));
console.log("Caught after one compiled move. Two frames in the trace.");

// Move the boundary down one frame. The same throw is now caught
// locally. It needs callers for the trace and may not count as an exit.
const tasks = field(s, 6), task = tasks.b.a.b;
// Keep the heap known here so the scope write cannot stop the probe
// before it tries to collect the trace.
function enclosing(tail: typeof nil) {
  const row = pair(tasks.b.a.a, pair(cons(stack(s).b.b.b.a, tail), task.b));
  return set(s, 6, cons(row, tasks.b.b));
}
const local = specialise(root, pair(zero, nil), enclosing(callers()));
assert(local.reasons.includes("caller access inside method"));
const stop = prefix(local, enclosing(nil), 50);
assert.equal(stop.why, "resume");
assert.equal(stop.moves, 2);
assert(equal(stop.state, run(root, input(s))!));
console.log("The local catch resumes Core before it needs the caller trace.");
