// Keep dispatch choices and structure. Give the payload of each word,
// reference and pointer a fresh register. This also visits tuples packed
// for varargs. The entry matcher must reconstruct the entire real state.
import { type V, type Code, nil, zero, cons, pair, field } from "../melt/values";
import { items, list, set, some, record, tag } from "../melt/entry";
import { stack } from "../melt/check";
import { shortcut } from "../melt/native";
import { compile, Reg, type Row } from "../melt-proved/emit";

export function wide(root: Code, state: V) {
  let n = 0, v = 0;
  const word = () => new Reg(true, n++) as V;
  const any = () => new Reg(false, v++) as V;
  const heap = any(), bindings: Row[] = [];

  // State.Obj. A memory or string has a variable length list. For a
  // small record retain each field's shape and follow one level of
  // references so an array's backing store can have its own premise.
  function ref(old: V, depth: number): V {
    const k = any();
    if (depth < 0 || bindings.length >= 12) return k;
    const result = shortcut(1, pair(pair(zero, old), state.a));
    if (!result?.a.n) return k;
    const obj = result.b, t = obj.a;
    const id = t.a.n === 0n ? t.b.a.n : -1n;
    const cells = field(obj, 3);
    let tail = cells, count = 0;
    while (tail.a.n && count <= 16) { count++; tail = tail.b.b; }
    const row: Row = { tag: "row", heap, k, value: obj };
    // On entry the parent row binds the key for each child.
    bindings.push(row);
    const payload = id === 28n || id === 32n || count > 16 ? any()
      : list(items(cells).map(cell => cell.a.n ? some(pattern(cell.b, depth - 1)) : cell));
    row.value = record(t, any(), word(), payload);
    return k;
  }
  function fields(xs: V, depth: number): V {
    if (xs.a.n === 24n) return xs;
    if (xs.a.n === 26n) return tag(26, fields(xs.b.a, depth));
    return tag(25, pattern(xs.b.a, depth), fields(field(xs, 2), depth));
  }
  function pattern(x: V, depth: number): V {
    const t = x.b.a;
    switch (x.a.n) {
      case 10n: return tag(10, t, word());
      case 11n: return tag(11, t, fields(field(x, 2), depth));
      case 12n: return tag(12, t, ref(field(x, 2), depth));
      case 13n: return tag(13, t, ref(field(x, 2), depth), word());
      case 14n: case 15n: {
        const place = field(x, 2);
        const p = place.a.n === 20n ? tag(20, ref(place.b.a, depth)) : place;
        return tag(Number(x.a.n), t, p, word());
      }
      // Symbol names, type values and definition identities are guards.
      default: return x;
    }
  }
  const frame = stack(state).b.a, count = Number(field(frame.a, 3).n);
  const slots = items(field(frame, 2)).map((cell, i) =>
    i && i < count && cell.a.n ? some(pattern(cell.b, 1)) : cell);
  const frames = cons(set(frame, 2, list(slots)), new Reg(false, v++, true) as V);
  const tasks = field(state, 6);
  // An enter statement saves the current scope from the task object.
  // Expose its cell layout, leaving every populated field unknown.
  if (items(field(frame.a, 1)).some(stmt => stmt.a.n === 5n)) {
    const k = tasks.b.a.a;
    const row = shortcut(1, pair(pair(zero, k), state.a));
    if (row?.a.n) {
      const cells = list(items(field(row.b, 3)).map(c => c.a.n ? some(any()) : c));
      bindings.push({ tag: "row", heap, k, value: record(row.b.a, any(), word(), cells) });
    }
  }
  const task = pair(tasks.b.a.a, pair(frames, tasks.b.a.b.b));
  const makers = field(state, 1);
  const maker = pair(makers.b.a.a, pair(word(), makers.b.a.b.b));
  const start = pair(heap, pair(cons(maker, makers.b.b), set(state.b.b, 4, cons(task, tasks.b.b))));
  const q = pair(zero, nil);
  // Long cold paths can multiply in code with many branches. Keep a
  // certified leave beyond this breadth-first prefix of the new graphs.
  const made = compile(root, undefined, q, start, undefined, 160, -1, false, bindings);
  return { root, q, made };
}
