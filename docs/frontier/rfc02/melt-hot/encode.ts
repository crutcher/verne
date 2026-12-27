// Convert the evaluator's constructor graph to machine.Core data. Follow
// the generated encoder for tags, especially the mutual type family.
// Compare this bridge separately with one-evaluator/image.ts and Core.
import { strict as assert } from "node:assert";
import { readFileSync, realpathSync } from "node:fs";
import type { Graph } from "../reopen/graph";
import { type V, num, one, zero, nil, cons, pair, equal, field } from "../melt/values";
import { record } from "../melt/entry";
import { term } from "../melt/prepare";

const read = (path: string) => readFileSync(path, "utf8");
const tags = new Map<string, V>();
const lib = import.meta.dir + "/../one-evaluator/terms/src/";
for (const [, module, name, tag] of read(realpathSync(term) + "/../src/Encode.antt")
  .matchAll(/^put\w+ \(?Jjulia_(State|Names)\.([^ )]+).*?\(\(pair \(num (\d+)\)/gm)) {
  tags.set("julia." + module + "." + name, num(+tag));
}
for (const [, name, tag] of read(lib + "Family.antt")
  .matchAll(/^ +encode\w+ \(?([^ )]+).*? = pair \(num (\d+)\)/gm)) {
  tags.set("julia.State." + name, num(+tag));
}
for (const [, name, tag] of read(lib + "Table.antt")
  .matchAll(/^foreign \(?N\.([^ )]+).*? = pair \(num (\d+)\)/gm)) {
  tags.set("julia.Names." + name, num(+tag));
}
assert.equal(tags.get("julia.State.bits")?.n, 10n);
assert.equal(tags.get("julia.Names.other")?.n, 263n);

function construct(name: string, xs: V[]) {
  switch (name) {
    case "std.List.Defs.[]": case "std.Option.none": return nil;
    case "std.List.Defs.◌∷◌": return cons(xs[0], xs[1]);
    case "std.Option.some": return pair(one, xs[0]);
    case "std.Bool.true": return one;
    case "std.Bool.false": return zero;
    case "#record:0,1": return pair(xs[0], xs[1]);
    case "julia.State.start": return pair(zero, xs[0]);
    case "julia.State.made": return pair(one, pair(xs[0], xs[1]));
    case "julia.Names.other": return pair(tags.get(name)!, xs[0]);
  }
  if (name.startsWith("#record:")) return record(...xs);
  const tag = tags.get(name);
  if (!tag) throw Error("Missing constructor " + name);
  return pair(tag, record(...xs));
}

// Visit once per node. Long lists use the explicit work stack. Carry
// sharing of the definition over a page break only after full comparison.
export class Encoder {
  private cache = new Map<number, V>();
  constructor(readonly g: Graph, last?: V) {
    if (last) {
      const state = g.get(g.roots[0], "state");
      assert(same(this.get(state), last), "discontinuity between pages");
      this.cache.set(g.get(state, "defs"), field(last, 7));
      this.cache.set(state, last);
    }
  }
  get(p: number): V {
    const g = this.g, cache = this.cache;
    if (cache.has(p)) return cache.get(p)!;
    const todo = [p];
    while (todo.length) {
      const x = todo[todo.length - 1];
      if (cache.has(x)) { todo.pop(); continue; }
      const name = g.name(x);
      if (name === "ℕ") cache.set(x, num(g.nat(x)));
      else {
        const fields: V[] = [];
        for (let i = 0; i < g.arity(x); i++) {
          const child = g.get(x, i);
          const v = cache.get(child);
          if (!v) { todo.push(child); break; }
          fields.push(v);
        }
        if (fields.length !== g.arity(x)) continue;
        cache.set(x, construct(name, fields));
      }
      todo.pop();
    }
    return cache.get(p)!;
  }
  state(i: number) { return this.get(this.g.get(this.g.roots[i], "state")); }
}

// Equal data can have different sharing. Use a work list at page cuts
// to avoid recursion through a large heap.
export function same(a: V, b: V) {
  const todo = [a, b];
  const seen = new Map<V, V>();
  while (todo.length) {
    const y = todo.pop()!, x = todo.pop()!;
    if (x === y || seen.get(x) === y) continue;
    if (x.k !== y.k) return false;
    if (!x.a) { if (!equal(x, y)) return false; }
    else {
      seen.set(x, y);
      todo.push(x.a, y.a, x.b, y.b);
    }
  }
  return true;
}
