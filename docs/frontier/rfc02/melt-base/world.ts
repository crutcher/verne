// Freeze the image and the quiet task, leaving the call and vector
// references in the machine. The key includes both image and world.
// Core chooses the object for each supported concrete signature.
import { strict as assert } from "node:assert";
import { writeFileSync } from "node:fs";
import { type V, field, num, nil, zero, equal } from "../melt/values";
import { argumentsOf, items, methodId, types, value, call, instantiate } from "../melt/entry";
import { start, parameter, type Program } from "../melt/specialise";
import { exported } from "../melt/pool";
import { type Block, hole, opaque, slot } from "../melt-sink/sink";
import { type Sample } from "./cases";
import { Arena } from "./arena";

const here = process.env.EVAL_WORK!;
const singleton = (v?: V) => v?.a.n === 11n && v.b.a.a.n === 0n ? Number(v.b.a.b.a.n) : 0;
const object = (m: Sample) => methodId(m.state);

export function world(m: Sample, all: Sample[], p: Program, arena: Arena) {
  const { state, boot, fn, suite, index, ts } = m;
  const image = all.findIndex(x => x.suite === suite) + 1;
  const version = Number(field(field(field(boot, 6).b.a.b, 1), 3).n);
  assert.equal(version, items(field(field(boot, 7), 2)).length);
  const signature = ts.reduce((s, t) => s * 256 + Number(types[t].b.a.n), 0);
  const key = [image, version, singleton(fn), signature];
  const rows = [...exported(suite, boot).entries].map(([id, row]) => {
    const chosen = all.find(t => t.suite === suite && object(t) === id);
    if (chosen) assert.equal(singleton(row.f), singleton(chosen.fn));
    return [singleton(row.f), id, chosen ? chosen.index + 1 : 0];
  }).sort((a, b) => a[0] - b[0]);
  assert(rows.some(([f, id, k]) => f === key[2] && id === object(m) && k === index + 1));

  // The whole heap is a constant shared tree. A dense projection gives
  // direct access to the sixteen header rows for the vector workloads.
  const vector = ts[0] === "Vector";
  const ring = Array.from({ length: vector ? 16 : 0 }, (_, i) => Array<bigint>(i).fill(0n));
  const { heap, args } = argumentsOf(boot, ring.map(() => "Vector"), ring);
  // In the additional collect_to! probe the two trailing Int64 arguments
  // are both 1. The first Int64 (the iterator) varies on every call.
  const initial = (x: bigint, y: bigint) => ts.map((t, i) =>
    t === "Vector" ? args[Number(x)] : value(t, num(i === 0 ? x : i === 1 ? y : 1n)));
  const entry = (x: bigint, y: bigint) => instantiate(state, initial(x, y), heap, nil, zero);
  const before = (x: bigint, y: bigint) => call(boot, fn, initial(x, y), heap);

  const b = p.entry;
  const holes = b.args.filter(x => hole(x) && x !== b.tree.a);
  const maker = field(b.tree, 1).b.a.b.a;
  const fields = holes.filter(x => x !== maker);
  const bind = new Map<number, string>([[slot(b, maker), "0"]]);
  const headers: (number | bigint)[][] = [];
  if (vector) {
    // checkedMap visits key, address option, byte size, memory, offset,
    // length in preorder. Verify the projection before emitting any code.
    assert.deepEqual(fields.map(opaque), [true, true, false, true, false, false, ...ts.slice(1).map(() => false)]);
    const names = ["h.reference", "h.address", "h.bytes", "h.memory", "h.offset", "h.length", "s.y", "1", "1"];
    fields.forEach((x, i) => bind.set(slot(b, x), names[i]));
    for (const [i, xs] of ring.entries()) {
      const at = start(p, entry(BigInt(i), 0n));
      assert(!at.declined && at.lookups === 1);
      const row = fields.slice(0, 6).map(x => at.args[slot(b, x)]);
      if (ts.length === 4)
        assert.deepEqual(fields.slice(6).map(x => at.args[slot(b, x)].n), [0n, 1n, 1n]);
      assert(equal(row[0], field(args[i], 2)) && equal(row[1], nil));
      assert(row[2].n === 24n && row[4].n === 0n && row[5].n === BigInt(i));
      const data = items(heap).at(-2 * (16 - i) + 1)!;
      assert(equal(data.a, row[3]));
      headers.push([row[0].b.n, ...row.map((x, j) => opaque(fields[j]) ? arena.intern(x) : x.n),
        items(field(data.b, 3)).length]);
    }
  } else {
    const at = start(p, entry(41n, 43n));
    assert(!at.declined && fields.length === ts.length);
    fields.forEach((x, j) => {
      assert.equal(at.args[slot(b, x)].n, j ? 43n : 41n);
      bind.set(slot(b, x), j ? "s.y" : "s.x");
    });
  }
  const table = [[...key, arena.intern(heap), rows.length], ...rows, ...headers];
  writeFileSync(here + "/book-" + index, table.map(r => r.join(" ")).join("\n") + "\n");

  // Shape zero in the Julia trajectory is the call before dispatch.
  const params = ts.map(t => parameter(t !== "Vector"));
  const tree = call(boot, fn, ts.map((t, i) => value(t, params[i])), parameter());
  const first = { tree, args: [tree.a, ...params], slots: [0, 1, 2, 3, 4] } as Block;
  const bootCode = params.map((_, i) => "let r" + (1 + i) + " = " +
    (i === 0 ? vector ? "h.reference" : "s.x" : i === 1 ? "s.y" : "1") + ";");
  const saveBoot = [...bootCode, arena.save(first, "true"),
    "return (0, " + arena.describe(first).id + ", 0);"].join("\n");
  return { key, entries: rows.length, object: object(m), vector, entry, before, bind, saveBoot,
    references: headers.map(h => BigInt(h[1])) };
}
export type World = ReturnType<typeof world>;
