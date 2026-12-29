// Interpret the plain data of definition/src/State.antt. No Julia
// getters, indexing methods or show methods run during inspection.
import type { Graph, Term } from "./graph";

type Slot = { task: string; height: number; slot: number; static: boolean };
type Cell = { ref: string; index: number };
export type Target = Slot | Cell;
type Value = Term | undefined;

// From Known.antt. A different module can use the same type names.
const Tuple = 10, Nothing = 11, UInt8 = 18, StringType = 28, Memory = 32, ArrayType = 35, NamedTuple = 46, Window = 97;

export function taskStack(g: Graph, state: Term, task?: string) {
  const current = g.ref(g.get(g.get(g.get(state, "threads"), 0), "runs"));
  for (const pair of g.items(g.get(state, "tasks"))) {
    if (g.ref(g.get(pair, 0)) === (task ?? current))
      return { current, frames: g.list(g.get(g.get(pair, 1), "stack")) };
  }
  return { current, frames: [] as number[] };
}

export function position(g: Graph, frame: Term) {
  const body = g.get(frame, "body"), pc = g.num(g.get(frame, "pc"));
  const file = g.text(g.get(body, "file")), name = g.text(g.get(body, "name"));
  const lines = g.list(g.get(body, "lines"));
  return { file, name, pc, line: lines[pc - 1] ? g.num(lines[pc - 1]!) : 0 };
}

function bits(name: string, n: bigint) {
  if (name === "Bool") return n ? "true" : "false";
  if (/^Int(8|16|32|64|128)$/.test(name)) return String(BigInt.asIntN(Number(name.slice(3)), n));
  if (/^UInt(8|16|32|64|128)$/.test(name)) return "0x" + n.toString(16).padStart(Number(name.slice(4)) / 4, "0");
  if (name === "Float64" || name === "Float32") {
    const data = new DataView(new ArrayBuffer(8));
    data.setBigUint64(0, n);
    const value = name === "Float64" ? data.getFloat64(0) : data.getFloat32(4);
    return Object.is(value, -0) ? "-0.0" : value.toString();
  }
  return name + "(0x" + n.toString(16) + ")";
}

export class State {
  readonly state: Term;
  readonly frames: Term[];
  readonly task: string;
  private heap: Map<string, Term>;
  private types: Term[];

  constructor(readonly g: Graph, readonly root: Term) {
    this.state = g.get(root, "state");
    const { frames, current } = taskStack(g, this.state);
    this.task = current;
    this.frames = frames;
    this.heap = g.map(g.get(this.state, "heap"));
    this.types = g.list(g.get(g.get(this.state, "defs"), "types"));
  }

  private kind(t: Term) {
    const g = this.g;
    return g.tag(t) === "named" ? g.num(g.get(t, 0)) : -1;
  }

  private type(t: Term) {
    const d = this.types[this.kind(t)];
    return d ? this.g.text(this.g.get(d, "name")) : this.g.tag(t);
  }

  private fieldNames(t: Term) {
    const kind = this.kind(t), d = this.types[kind], g = this.g;
    // The names of a NamedTuple are its first type parameter.
    if (kind === NamedTuple) {
      const params = g.get(t, 1);
      if (g.tag(params) !== "more") return [];
      return this.fields(g.get(params, 0)).map(x => x && g.tag(x) === "sym" ? g.text(g.get(x, 0)) : "");
    }
    return d ? g.list(g.get(d, "fields")).map(x => g.text(x)) : [];
  }

  private cell(c: Term): Value {
    return this.g.tag(c) === "some" ? this.g.get(c, 0) : undefined;
  }

  private memory(ref: string): Value[] {
    const g = this.g, obj = this.heap.get(ref);
    if (!obj) throw Error("Missing object @" + ref);
    return g.list(g.get(obj, "cells")).map(c => this.cell(c));
  }

  private fields(v: Term): Value[] {
    const g = this.g, out: Value[] = [];
    if (g.tag(v) === "ref") return this.memory(g.ref(g.get(v, 1)));
    if (g.tag(v) !== "struct") return out;
    let p = g.get(v, 1);
    while (g.tag(p) !== "empty") {
      if (g.tag(p) === "more") {
        out.push(g.get(p, 0));
        p = g.get(p, 1);
      } else {
        out.push(undefined);
        p = g.get(p, 0);
      }
    }
    return out;
  }

  // Memory and MemoryRef both carry their element type as parameter two.
  private elementType(t: Term) {
    const g = this.g, params = g.get(t, 1);
    const second = g.get(g.get(params, 1), 0);
    if (g.tag(second) !== "typ") throw Error("Unknown Memory element type");
    return g.get(second, 0);
  }

  // Equal types can occupy different nodes in the saved graph.
  private sameType(a: Term, b: Term) {
    const g = this.g, todo = [a, b];
    while (todo.length) {
      const y = todo.pop()!, x = todo.pop()!;
      if (x === y) continue;
      if (g.name(x) !== g.name(y)) return false;
      if (g.name(x) === "ℕ") {
        if (g.nat(x) !== g.nat(y)) return false;
      } else {
        for (let i = 0; i < g.arity(x); i++) todo.push(g.get(x, i), g.get(y, i));
      }
    }
    return true;
  }

  // Fields.store_of and Memory.seen_through distinguish the Window's
  // pointer and length from the cells it exposes. Keep the physical
  // address with the values so print and who follow the same alias.
  private storage(t: Term, ref: string) {
    const g = this.g, obj = this.heap.get(ref);
    if (!obj) throw Error("Missing object @" + ref);
    const cells = this.memory(ref);
    if (this.kind(g.get(obj, "type")) !== Window) return { ref, offset: 0, data: cells };
    const [ptr, count] = cells;
    if (!ptr || !count || g.tag(ptr) !== "ptr" || g.tag(count) !== "bits") return;
    const length = g.num(g.get(count, 1)), place = g.get(ptr, 1);
    if (!length) return { ref, offset: 0, data: [] };
    if (g.tag(place) !== "inside") return;
    const owner = g.ref(g.get(place, 0)), backing = this.heap.get(owner);
    if (!backing) return;
    const type = g.get(backing, "type"), element = this.elementType(t);
    const bytes = g.num(g.get(ptr, 2)), data = this.memory(owner);
    // Memory.memorynew_row allocates count * stride bytes. An unaligned
    // or reinterpreted view may span cells and has no single writer here.
    let stride: number;
    if (this.kind(type) === Memory && this.sameType(element, this.elementType(type)))
      stride = g.num(g.get(backing, "bytes")) / data.length;
    else if (this.kind(type) === StringType && this.kind(element) === UInt8) stride = 1;
    else return;
    if (!Number.isSafeInteger(stride) || stride <= 0 || bytes % stride !== 0) return;
    const offset = bytes / stride;
    if (offset + length > data.length) return;
    return { ref: owner, offset, data: data.slice(offset, offset + length) };
  }

  // The MemoryRef offset is in elements relative to the window.
  private sequence(v: Term) {
    const g = this.g, t = g.get(v, 0);
    if (this.kind(t) === Memory) return this.storage(t, g.ref(g.get(v, 1)));
    const [item, dims] = this.fields(v);
    if (!item || !dims || g.tag(item) !== "item") throw Error("Unknown array layout");
    const store = this.storage(g.get(item, 0), g.ref(g.get(item, 1)));
    if (!store) return;
    const offset = g.num(g.get(item, 2));
    const length = this.fields(dims).reduce<number>((n, x) => n * g.num(g.get(x!, 1)), 1);
    if (offset + length > store.data.length) return;
    return { ref: store.ref, offset: store.offset + offset, data: store.data.slice(offset, offset + length) };
  }

  show(v: Value, depth = 1): string {
    if (!v) return "#undef";
    const g = this.g, tag = g.tag(v);
    if (tag === "sym") return ":" + g.text(g.get(v, 0));
    const t = g.get(v, 0), name = this.type(t), kind = this.kind(t);
    if (tag === "bits") {
      const n = g.nat(g.get(v, 1));
      return kind >= 12 && kind <= 25 ? bits(name, n) : name + "(0x" + n.toString(16) + ")";
    }
    if (tag === "typ") return name;
    if (tag === "item") return "MemoryRef@" + g.ref(g.get(v, 1)) + "+" + g.num(g.get(v, 2));
    if (tag === "ptr") return name + "(offset " + g.nat(g.get(v, 2)) + ")";
    if (tag === "placed") return name + "(address, offset " + g.nat(g.get(v, 2)) + ")";
    if (tag === "def") return name + "#" + g.num(g.get(v, 1));
    if (kind === Nothing) return "nothing";
    const id = tag === "ref" ? "@" + g.ref(g.get(v, 1)) : "";
    if (kind === StringType && id) {
      const chars = this.fields(v).slice(0,-1).map(b => b ? g.num(g.get(b, 1)) : 0);
      return JSON.stringify(Buffer.from(chars).toString());
    }
    const seq = kind === ArrayType || kind === Memory;
    if (depth < 0 || !depth && !seq) return name + id;
    const values = seq ? this.sequence(v)?.data : this.fields(v);
    if (!values) return name + id + " (unavailable storage)";
    if (!values.length && !seq && kind !== Tuple) return name + id;
    const fields = this.fieldNames(t), tuple = kind === Tuple;
    const parts = values.slice(0, 12).map((x, i) =>
      (tuple || seq ? "" : (fields[i] ?? (i+1)) + "=") + this.show(x, depth - 1));
    if (values.length > parts.length) parts.push("…");
    const body = parts.join(", ");
    if (seq) return "[" + body + "]" + id;
    if (tuple) return "(" + body + (parts.length === 1 ? "," : "") + ")";
    return name + id + "(" + body + ")";
  }

  ending() {
    const g = this.g, option = g.get(this.state, "over");
    if (g.tag(option) === "none") return "";
    const end = g.get(option, 0), value = g.get(end, 0);
    switch (g.tag(end)) {
      case "exits": return "exit " + g.num(value);
      case "stops": return "stopped " + g.tag(value) + " " + g.text(g.get(value, 0));
      default: return g.tag(end) + " " + this.show(value);
    }
  }

  slots(frame: Term) {
    const g = this.g, body = g.get(frame, "body");
    const names = g.list(g.get(body, "slots")).map(p => g.text(p));
    const locals = g.list(g.get(frame, "slots")).map(c => this.cell(c));
    const params = g.list(g.get(frame, "statics")).map(c => this.cell(c));
    for (const v of g.items(g.get(body, "statics"))) names.push(g.text(g.get(v, 1)));
    return [...locals, ...params].map((value, i) => {
      const name = names[i] ?? "";
      const label = !name || names.indexOf(name) !== names.lastIndexOf(name) ? name + "@" + (i+1) : name;
      return { name, label, value, static: i >= locals.length };
    });
  }

  lookup(level: number, path: string): { value: Value; target: Target } {
    const g = this.g, frame = this.frames[level];
    if (!frame) throw Error("No frame here");
    const first = path.match(/^[^.\[\]\s]+/)?.[0];
    if (!first) throw Error("Use a slot name, optionally followed by .field or [index]");
    const slots = this.slots(frame);
    const matches = slots.flatMap(({ name, label }, i) =>
      first === name || first === label || first === "@" + (i+1) ? [i] : []);
    if (!matches.length) throw Error("No local " + first + " in this frame");
    if (matches.length > 1) throw Error("Choose " + matches.map(i => slots[i]!.label).join(" or "));
    const slot = matches[0]!;
    let target: Target = { task: this.task, height: this.frames.length - level, slot, static: slots[slot]!.static };
    let value = slots[slot]!.value, rest = path.slice(first.length);
    while (rest) {
      const match = /^(?:\.([^.\[\]\s]+)|\[([1-9]\d*)\])/.exec(rest);
      if (!match || !value) throw Error(!value ? "Unassigned value" : "Bad path at " + rest);
      rest = rest.slice(match[0].length);
      const t = g.get(value,0), name = this.type(t), kind = this.kind(t), field = match[1];
      if (!field && (kind === ArrayType || kind === Memory)) {
        const store = this.sequence(value);
        if (!store) throw Error("Cannot resolve this storage to individual cells");
        const { ref, offset, data } = store;
        const index = Number(match[2]) - 1;
        if (index >= data.length) throw Error("Array index outside 1…" + data.length);
        target = { ref, index: offset + index };
        value = data[index];
        continue;
      }
      if (!field && kind !== Tuple && kind !== NamedTuple)
        throw Error("Indexing is available on arrays, tuples and memory");
      const fields = this.fields(value);
      const i = field && kind !== Tuple ? this.fieldNames(t).indexOf(field) : Number(field ?? match[2])-1;
      if (!Number.isSafeInteger(i) || i < 0 || i >= fields.length || field && kind === Memory)
        throw Error("No such field or element in " + name);
      // Immutable fields are part of the containing slot or cell.
      if (g.tag(value) === "ref") target = { ref: g.ref(g.get(value, 1)), index: i };
      value = fields[i];
    }
    return { value, target };
  }
}
