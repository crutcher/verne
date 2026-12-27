// Count actual jumps in one activation. The caller stays at its call
// site until the return. Its trip includes work in all those callees.
import { strict as assert } from "node:assert";
import { type Code, type V, field, equal } from "./values";
import { stack, input } from "./check";
import { items, text, vectorOf } from "./entry";
import { ended } from "./baseline";
import { type Bank, run } from "./counter";

const at = (xs: V, i: bigint) => {
  while (--i > 0n) xs = xs.b.b;
  return xs.b.a;
};
const pc = (f: V) => field(f, 1).n;

function operand(f: V, a: V) {
  if (a.a.n === 2n) return a.b.a;
  if (a.a.n === 0n || a.a.n === 1n) return at(field(f, 2 + Number(a.a.n)), a.b.a.n).b;
}

// Count ordinary successful element reads and writes. Match the actual
// builtin and the MemoryRef, including its physical index, to a live
// range in a one-dimensional Array. A length or capacity test is free
// of element accesses. Do not count a header write or a bounds error.
function access(s: V, f: V, stmt: V): string {
  const rhs = stmt.a.n === 0n ? stmt.b.a : stmt.a.n === 1n ? field(stmt, 2) : undefined;
  if (rhs?.a.n !== 1n) return "";
  const args = rhs.b.a;
  const fn = operand(f, args.b.a);
  if (fn?.a?.n !== 11n || fn.b.a.a.n !== 0n) return "";
  const decl = at(field(s, 7).a, fn.b.a.b.a.n + 1n);
  if (!field(decl, 9).a.n) return "";
  const name = text(decl.a);
  const kind = name === "#memoryrefget" || name === "#const_memoryrefget" ? "R"
    : name === "#memoryrefset!" ? "W" : "";
  if (!kind) return "";
  const ref = operand(f, args.b.b.b.a);
  assert.equal(ref?.a.n, 13n);
  const pos = field(ref!, 3).n;
  for (const { b: obj } of items(s.a)) {
    const ty = obj.a;
    if (ty.a.n !== 0n || ty.b.a.n !== 35n || !equal(ty, vectorOf(field(ty, 2).b.a.b.a))) continue;
    const cells = field(obj, 3);
    const r = cells.b.a.b;
    if (r.a?.n !== 13n || !equal(field(ref!, 2), field(r, 2))) continue;
    const shape = cells.b.b.b.a.b;
    if (shape.a?.n !== 11n) continue;
    const length = field(field(shape, 2).b.a, 2).n, start = field(r, 3).n;
    if (start <= pos && pos < start + length) return kind;
  }
  return "";
}

export type Trip = { start: number; end: number; reads: number; writes: number };
export type Loop = { depth: number; name: string; from: number; to: number; trips: Trip[] };
export const touched = (l: Loop) => l.trips.some(t => t.reads + t.writes > 0);

export function follow(root: Code, s: V, bank: Bank, limit: number, stopOnWitness = false) {
  const loops: Loop[] = [];
  const frames: { starts: Map<number, Omit<Trip, "end">>; edges: Map<number, Loop> }[] = [];
  let reads = 0, writes = 0, moves = 0;
  for (; !ended(s) && moves < limit; moves++) {
    const before = items(stack(s)), depth = before.length;
    const next = run(root, input(s), undefined, undefined, bank);
    assert(next, "Core exhausted fuel");
    const after = items(stack(next));
    if (depth) {
      const active = frames[depth - 1] ??= { starts: new Map(), edges: new Map() };
      const f = before[0], from = Number(pc(f));
      active.starts.set(from, { start: moves, reads, writes });
      if (after.length === depth && !ended(next) && f.a === after[0].a) {
        const to = Number(pc(after[0])), stmt = at(field(f.a, 1), BigInt(from));
        if (to === from + 1) {
          const kind = access(s, f, stmt);
          if (kind === "R") reads++;
          if (kind === "W") writes++;
        } else if (to <= from && (stmt.a.n === 2n || stmt.a.n === 3n)) {
          const start = active.starts.get(to);
          if (start) {
            if (!active.edges.has(from)) {
              const loop = { depth, name: text(f.a.a), from, to, trips: [] };
              loops.push(loop);
              active.edges.set(from, loop);
            }
            active.edges.get(from)!.trips.push({ start: start.start, end: moves + 1,
              reads: reads - start.reads, writes: writes - start.writes });
          }
        }
      }
    }
    if (after.length < frames.length) frames.length = after.length;
    s = next;
    if (stopOnWitness && loops.some(l => l.depth === 1 && l.trips.length >= 3 && touched(l))) { moves++; break; }
  }
  const end = ended(s) ? field(s, 9).b.a.n : -1n;
  return { s, moves, end: Number(end), loops: loops.filter(l => l.trips.length >= 3) };
}
