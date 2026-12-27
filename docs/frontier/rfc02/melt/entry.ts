// Encodings follow one-evaluator/terms/src/{Family,Enc}.antt and
// one-evaluator/gen/encode.ts. Records end in zero. Options and Julia
// lists have different payloads from the recursive type family.
import { strict as assert } from "node:assert";
import { type V, num, zero, one, nil, cons, pair, field, equal } from "./values";
import { stack } from "./check";

export const record = (...fields: V[]) => fields.reduceRight((t, x) => pair(x, t), zero);
export const tag = (n: number, ...xs: V[]) => pair(num(n), record(...xs));
export const some = (v: V) => pair(one, v);
export const list = (xs: V[]) => xs.reduceRight((t, x) => cons(x, t), nil);
export function items(xs: V) {
  const out: V[] = [];
  for (; xs.a.n; xs = xs.b.b) out.push(xs.b.a);
  return out;
}
export function set(v: V, i: number, x: V): V {
  return i ? pair(v.a, set(v.b, i - 1, x)) : pair(x, v.b);
}
export const text = (xs: V) => new TextDecoder().decode(Uint8Array.from(items(xs), x => Number(x.n)));
export const vals = (...xs: V[]) => xs.reduceRight((t, x) => tag(25, x, t), tag(24));
export const named = (id: number, ...xs: V[]) => tag(0, num(id), vals(...xs));
export const typ = (t: V) => tag(17, t);
const int = named(16);
export const word = (n: V) => tag(10, int, n);
export const vectorOf = (element: V) => named(35, typ(element), word(one));
const vector = vectorOf(int);
const start = (i: number) => pair(zero, num(i));
export const types = { Int64: int, UInt64: named(21), Bool: named(12), Char: named(26), Vector: vector };
export type Type = keyof typeof types;
export const value = (type: Type, x: V) => tag(type === "Vector" ? 12 : 10, types[type], x);

// Build two sorted rows per vector, as in unknown-inputs/src/{Vector,
// Memories}.antt. Spare cells follow the live data. References can alias.
const order = tag(16, list(Array.from(new TextEncoder().encode("not_atomic"), num)));
const space = tag(10, named(34, tag(18, named(29), zero)), zero);
const memory = (id: number, element = int) => named(id, order, typ(element), space);
export const storage = (at: V, bytes: V, cells: V, element = int) =>
  record(memory(32, element), at, bytes, cells);
export function header(at: V, bytes: V, m: V, offset: V, length: V, element = int) {
  const tuple = tag(11, named(10, typ(int)), vals(word(length)));
  const ref = tag(13, memory(33, element), m, offset);
  return record(vectorOf(element), at, bytes, list([some(ref), some(tuple)]));
}
export function argumentsOf(s: V, ts: Type[], data: (bigint | bigint[])[], alias = false, base = 100000) {
  const rows: V[] = [];
  let first: V | undefined;
  const args = ts.map((t, i) => {
    if (t !== "Vector") return value(t, num(data[i] as bigint));
    if (alias && first) return value(t, first);
    const xs = data[i] as bigint[];
    const p = start(base + rows.length), m = start(base + rows.length + 1);
    first ??= p;
    const cells = [...xs, 99n].map(x => some(word(num(x))));
    rows.push(pair(p, header(nil, num(24), m, zero, num(xs.length))),
      pair(m, storage(nil, num(cells.length * 8), list(cells))));
    return value(t, p);
  });
  if (!rows.length) return { heap: s.a, args };
  const old = items(s.a);
  assert(old.every(r => r.a.a.n === 0n && r.a.b.n < base));
  return { heap: list([...old, ...rows]), args };
}

export function call(s: V, f: V, args: V[], heap = s.a) {
  const tasks = field(s, 6), task = tasks.b.a.b;
  const doing = set(set(field(task, 1), 1, f), 2, list(args));
  const row = pair(tasks.b.a.a, set(task, 1, doing));
  return pair(heap, set(s.b, 5, cons(row, tasks.b.b)));
}
export function methodId(s: V) {
  const frames = stack(s);
  return frames.a.n ? Number(field(frames.b.a, 7).b.b.n) : -1;
}

// The callee and any static bindings are fixed. Replace just the value
// arguments, including those packed by dispatch into the last tuple.
export function instantiate(s: V, args: V[], heap: V, tail: V, made: V) {
  const task = field(s, 6).b.a.b, frame = stack(s).b.a;
  const slots = items(field(frame, 2)), body = frame.a;
  const ordinary = Number(field(body, 3).n - field(body, 4).n) - 1;
  for (let i = 0; i < ordinary; i++) slots[i + 1] = some(args[i]);
  if (field(body, 4).n) {
    const tuple = slots[ordinary + 1].b;
    assert.equal(tuple.a.n, 11n);
    slots[ordinary + 1] = some(set(tuple, 2, vals(...args.slice(ordinary))));
  } else assert.equal(ordinary, args.length);
  const frames = cons(set(frame, 2, list(slots)), tail);
  const tasks = field(s, 6), row = pair(tasks.b.a.a, pair(frames, task.b));
  const makers = field(s, 1);
  const next = cons(pair(makers.b.a.a, pair(made, makers.b.a.b.b)), makers.b.b);
  return pair(heap, pair(next, set(s.b.b, 4, cons(row, tasks.b.b))));
}

export function verifyEntry(s: V, args: V[]) {
  assert.equal(field(stack(s).b.a, 1).n, 1n);
  assert(equal(s, instantiate(s, args, s.a, nil, zero)), "argument layout");
}
