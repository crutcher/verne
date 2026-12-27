// Print one record per move. A second argument selects a single method.
import { strict as assert } from "node:assert";
import { type V, Kind, num, loadCode, field, pair } from "./values";
import { run, stats, charge } from "./counter";
import { entries, input, stack } from "./check";
import { markers, term } from "./prepare";

// Replace the input words, heap, stack tail and optional allocation count.
// The template is shared, so do not replace the empty tail by identity.
export function fill(s: V, args: V[], heap: V, below: V, made?: V): V {
  function slots(v: V): V {
    if (v.k === Kind.Num) return args[markers.indexOf(v.n)] ?? v;
    return pair(slots(v.a), slots(v.b));
  }
  function set(v: V, i: number, x: V): V {
    return i ? pair(v.a, set(v.b, i - 1, x)) : pair(x, v.b);
  }
  const tasks = field(s, 6), task = tasks.b.a.b, frame = task.a.b.a;
  const top = set(frame, 2, slots(field(frame, 2)));
  const next = pair(pair(task.a.a, pair(top, below)), task.b);
  const map = pair(tasks.a, pair(pair(tasks.b.a.a, next), tasks.b.b));
  const rest = set(s.b, 5, map);
  if (!made) return pair(heap, rest);
  const m = rest.a;
  const row = pair(m.b.a.a, pair(made, m.b.a.b.b));
  return pair(heap, pair(pair(m.a, pair(row, m.b.b)), rest.b));
}
export function size(v: V) {
  const seen = new Set<V>();
  function visit(x: V) {
    if (seen.has(x)) return;
    seen.add(x);
    if (x.k === Kind.Pair) { visit(x.a); visit(x.b); }
  }
  visit(v);
  return seen.size;
}
export function ended(state: V) { return field(state, 9).a.n === 1n; }
export const startPath = () => process.env.STARTS ?? process.argv[2];

if (import.meta.main) {
  const { root } = loadCode(term + "/step");
  for (const { state, argc, name } of entries(startPath())) {
    if (process.argv[3] && process.argv[3] !== name) continue;
    const t = stats(), cache = new Map(), start = performance.now();
    for (let rep = 0; rep < Number(process.env.REPS ?? 1); rep++) {
      let s = fill(state, [num(3), num(2)].slice(0, argc), state.a, stack(state).b.b);
      let moves = 0;
      while (!ended(s)) {
        const step = stats();
        s = run(root, input(s), step, undefined, cache)!;
        assert(s && ++moves < 10000);
        if (!rep) console.log(name, moves, JSON.stringify(step));
        charge(t, step);
      }
    }
    console.error(name, size(state), JSON.stringify(t), (performance.now() - start).toFixed(1), "ms");
  }
}
