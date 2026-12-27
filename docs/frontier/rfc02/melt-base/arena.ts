// A node in a saved state is a number, a reference into the shared image,
// or a pair of earlier nodes. A compact save writes only the leaves. Its
// shape number identifies the remaining rows without writing them out.
import { strict as assert } from "node:assert";
import { type V, Kind, num, pair } from "../melt/values";
import { type Block, hole, opaque, slot } from "../melt-sink/sink";

const base = 1 << 30;
const alias = 1n << 63n;
export type Shape = { id: number; leaves: V[]; pairs: number[][] };
export class Arena {
  constants: V[] = [];
  rows: string[] = [];
  pool = new Map<V, number>();
  shapes: Shape[] = [];
  ids = new Map<Block, Shape>();

  intern(v: V): number {
    const old = this.pool.get(v);
    if (old !== undefined) return old;
    assert(v && !v.open && v.k !== Kind.Clos);
    const row = v.k === Kind.Num ? "0 " + v.n : (1 + this.intern(v.a)) + " " + this.intern(v.b);
    const id = base + this.constants.length;
    this.rows.push(row);
    this.pool.set(v, id);
    this.constants.push(v);
    return id;
  }

  describe(b: Block) {
    if (this.ids.has(b)) return this.ids.get(b)!;
    const leaves: V[] = [], pairs: number[][] = [], local = new Map<V, number>();
    // All the holes in the state come first. Extra map observations
    // participate in the computation but aren't additional state fields.
    const scan = (x: V) => {
      if (!x.open || local.has(x)) return;
      if (hole(x)) local.set(x, leaves.push(x) - 1);
      else { scan(x.a); scan(x.b); }
    };
    scan(b.tree);
    function ref(a: Arena, x: V): number {
      if (!x.open) return a.intern(x);
      if (!local.has(x)) {
        const row = [1 + ref(a, x.a), ref(a, x.b)];
        local.set(x, leaves.length + pairs.push(row) - 1);
      }
      return local.get(x)!;
    }
    assert.equal(ref(this, b.tree), leaves.length + pairs.length - 1);
    const shape = { id: this.shapes.length + 1, leaves, pairs };
    this.shapes.push(shape);
    this.ids.set(b, shape);
    return shape;
  }

  save(b: Block, compact: string) {
    const { leaves, pairs } = this.describe(b);
    const rows = leaves.map(x => "out.push((" + (opaque(x) ? alias : 0) + ", " +
      (x === b.tree.a ? "heap" : "r" + slot(b, x)) + "));");
    if (compact !== "true") {
      rows.push("if !(" + compact + ") {");
      for (const [a, c] of pairs) rows.push("    out.push((" + a + ", " + c + "));");
      rows.push("}");
    }
    return ["out.clear();", ...rows].join("\n");
  }

  decode(id: number, data: bigint[]) {
    const { leaves, pairs } = this.shapes[id - 1];
    const nodes: V[] = [];
    const get = (n: number) => {
      const v = n >= base ? this.constants[n - base] : nodes[n];
      assert(v);
      return v;
    };
    assert(data.length === leaves.length * 2 || data.length === (leaves.length + pairs.length) * 2);
    for (const [i, leaf] of leaves.entries()) {
      const [a, b] = data.slice(2 * i, 2 * i + 2);
      assert.equal(a, opaque(leaf) ? alias : 0n);
      nodes.push(a === 0n ? num(b) : get(Number(b)));
    }
    for (const [a, b] of pairs) {
      const i = 2 * nodes.length;
      if (data.length > i) {
        assert.equal(data[i], BigInt(a));
        assert.equal(data[i + 1], BigInt(b));
      }
      nodes.push(pair(get(a - 1), get(b)));
    }
    return nodes.at(-1)!;
  }
}
