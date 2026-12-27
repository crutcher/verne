// Specialise a repeated Core call. Parameters are opaque trees or numbers.
// A block accepts one exact pattern of pairs with parameters at the holes.
// It returns a complete tree and transfers registers to the next block.
import { type Code, type V, Kind, Op, zero, num, pair, clos, calc, equal, field } from "./values";
import { inspect, nativeRead, type Counts } from "./counter";
import { shortcut } from "./native";

class Stop {
  constructor(readonly why: string) {}
}
type Action = "arg" | "left" | "right" | "prim" | "pair" | "native";
class Expr implements V {
  open = true;
  callers = false;
  mark = 0;
  c!: Code;
  writes: [V, V][] = [];
  // Simultaneous observations of this exact map. Keys may alias. A
  // write creates a new map with no observations, even for other keys.
  reads: [V, V][] = [];
  previous?: Expr;
  constructor(readonly op: Action, readonly natural: boolean, readonly i = 0,
              readonly a: V = zero, readonly b: V = zero) {}
  // A shortcut can transport an unknown. If it needs to inspect it,
  // abandon the reduction. Never guess what a native would return.
  get k(): Kind { throw new Stop("shape"); }
  get n(): bigint { throw new Stop("number"); }
}
export const parameter = (natural = false): V => new Expr("arg", natural);
// Keys must be ordinary entry parameters. Row templates have fresh
// parameters. The entry binder checks every row before taking a move.
export function checkedMap(rows: [V, V][]): V {
  const map = new Expr("arg", false);
  map.reads = rows;
  return map;
}
export function callers(): V {
  const tail = new Expr("arg", false);
  tail.callers = true;
  return tail;
}
class Handoff {
  constructor(readonly why: "return" | "throw") {}
}

// On canonical encodings equality is structural. Unknown fields can be
// the very same parameter. A natural differs from its successor.
function same(x: V, y: V): boolean | undefined {
  if (x === y) return true;
  if (x instanceof Expr || y instanceof Expr) {
    if (x instanceof Expr && x.previous === y || y instanceof Expr && y.previous === x) return false;
    return;
  }
  if (x.k !== y.k) return false;
  if (x.k === Kind.Num) return x.n === y.n;
  if (x.k !== Kind.Pair) return;
  const a = same(x.a, y.a), b = same(x.b, y.b);
  return a === false || b === false ? false : a && b;
}
class Branch {
  constructor(readonly x: Expr, readonly count: number) {}
}

// Number the open nodes in preorder. A retained subgraph is available
// under its old register. Ground trees have structural identifiers.
class Patterns {
  ids = new WeakMap<V, number>();
  pool = new Map<string, number>();
  literal(x: V): number {
    const old = this.ids.get(x);
    if (old !== undefined) return old;
    const key = x.k === Kind.Num ? "n" + x.n : x.k === Kind.Pair ?
      this.literal(x.a) + "." + this.literal(x.b) : "c" + x.c.id + "." + this.literal(x.a);
    if (!this.pool.has(key)) this.pool.set(key, this.pool.size);
    const id = this.pool.get(key)!;
    this.ids.set(x, id);
    return id;
  }
  describe(x: V) {
    const from: V[] = [], to: V[] = [], seen = new Map<V, number>();
    const tags: string[] = [];
    function visit(this: Patterns, v: V): V {
      if (!v.open) { tags.push("k" + this.literal(v)); return v; }
      const old = seen.get(v);
      if (old !== undefined) { tags.push("@" + old); return to[old]; }
      const index = from.push(v) - 1;
      seen.set(v, index);
      if (v instanceof Expr) {
        tags.push(v.callers ? "stack" : v.natural ? "n" : "v");
        const arg = new Expr("arg", v.natural);
        arg.callers = v.callers;
        to[index] = arg;
        tags.push("w" + v.writes.length);
        for (const [k, val] of v.writes) arg.writes.push([visit.call(this, k), visit.call(this, val)]);
        if (v.reads.length) {
          tags.push("r" + v.reads.length);
          for (const [k, val] of v.reads) arg.reads.push([visit.call(this, k), visit.call(this, val)]);
        }
        return arg;
      }
      if (v.k !== Kind.Pair) throw new Stop("escaping closure");
      tags.push("(");
      return to[index] = pair(visit.call(this, v.a), visit.call(this, v.b));
    }
    const tree = visit.call(this, x);
    // Forget a successor fact when either end stops being live.
    from.forEach((v, i) => {
      if (!(v instanceof Expr) || !v.previous) return;
      const j = seen.get(v.previous);
      if (j === undefined) return;
      tags.push(i + ">" + j);
      (to[i] as Expr).previous = to[j] as Expr;
    });
    return { key: tags.join(" "), from, to, tree };
  }
}

type Ref = V | number;
type Line = { op: Action; i: number; a: Ref; b: Ref; dst: number };
type Block = { tree: V; args: V[]; body: Path; slots: number[] };
type Copy = [number, number];
type Exit = { tag: "case"; test: Ref; arms: Path[] }
  | { tag: "next"; result: Ref; actual: Ref[]; block: Block; copies: Copy[] }
  | { tag: "handoff"; why: "return" | "throw" }
  | { tag: "resume"; why: string };
type Path = { lines: Line[]; exit: Exit };
export type Program = { entry: Block; blocks: number; instructions: number; reasons: string[]; skipped: number };

// A path-local instruction builder. Register operands may also be
// constants. The counter charges every emitted instruction including
// each non-shared pair needed to return an exact result.
function writer(regs: Map<V, number>) {
  const lines: Line[] = [];
  function ref(x: V): Ref {
    if (!x.open) return x;
    const old = regs.get(x);
    if (old !== undefined) return old;
    const a = ref(x.a), b = ref(x.b);
    const op = x instanceof Expr ? x.op : "pair";
    if (op === "arg") throw Error("unbound parameter");
    const index = regs.size;
    regs.set(x, index);
    lines.push({ op, i: x instanceof Expr ? x.i : 0, a, b, dst: index });
    return index;
  }
  return { lines, ref };
}

export function specialise(root: Code, fixed: V, initial: V): Program {
  const bank = new Map<Code, { arg: V; value: V }[]>();
  const shapes = new Patterns(), known = new Map<string, Block>(), queue: Block[] = [];
  const reasons = new Set<string>();
  let instructions = 0, skipped = 0;

  function link(v: V) {
    const { tree, key, from, to } = shapes.describe(v);
    let block = known.get(key);
    if (!block) {
      if (known.size >= 2048) throw new Stop("block limit");
      block = { tree, args: to, body: undefined!, slots: [] };
      known.set(key, block);
      queue.push(block);
    }
    return { block, from };
  }

  function reduce(tree: V, choices: number[]) {
    let branch = 0, left = 10_000_000;
    let touched = false;
    const projections = new Map<V, Expr[]>();
    const tests = new Map<Expr, number>();
    function project(x: V, right: boolean): V {
      if (x instanceof Expr) {
        // Probe with an empty tail only to identify the final move.
        // Both projections of nil are zero. Never emit this move.
        if (x.callers) { touched = true; return zero; }
        if (x.natural) throw new Stop("not a pair");
        if (!projections.has(x)) projections.set(x, []);
        return projections.get(x)![+right] ??= new Expr(right ? "right" : "left", false, 0, x);
      }
      if (x.k !== Kind.Pair) throw new Stop("not a pair");
      return right ? x.b : x.a;
    }
    function math(i: number, x: V, y: V): V {
      // Keep residues dynamic. Otherwise a counter initialised by a
      // literal can produce a fresh constant pattern on every lap.
      if (x.open || y.open || i === 4) {
        const z = new Expr("prim", true, i, x, y);
        if (i === 0 && x instanceof Expr && !y.open && y.n === 1n) z.previous = x;
        if (i === 0 && y instanceof Expr && !x.open && x.n === 1n) z.previous = y;
        return z;
      }
      if (x.k !== Kind.Num || y.k !== Kind.Num || i === 5 && y.n > 4096n)
        throw new Stop("arithmetic");
      return num(calc(i, x.n, y.n));
    }
    function go(c: Code, e: V): V {
      while (--left > 0) {
        switch (c.op) {
          case Op.Lit: return c.lit;
          case Op.Id: return e;
          case Op.Left: case Op.Right: return project(e, c.op === Op.Right);
          case Op.Access:
            for (let n = c.i; n; n--) e = project(e, false);
            return project(e, true);
          case Op.Seq: e = go(c.p, e); c = c.q; break;
          case Op.Fork: return pair(go(c.p, e), go(c.q, e));
          case Op.Lam: return clos(c.p, e);
          case Op.Applied: case Op.Call: {
            const f = c.op === Op.Call ? project(e, false) : go(c.p, e);
            const x = c.op === Op.Call ? project(e, true) : go(c.q, e);
            if (f instanceof Expr || f.k !== Kind.Clos) throw new Stop("call");
            e = pair(f.a, x);
            c = f.c;
            break;
          }
          case Op.Split: {
            const x = project(e, false);
            e = project(e, true);
            if (x instanceof Expr) {
              let count = 1, d = c.q;
              while (d.op === Op.Split) { count++; d = d.q; }
              // A previously selected exact tag can decide another case.
              let arm = tests.get(x);
              if (arm === undefined) {
                if (!x.natural && branch > 0) throw new Stop("opaque branch");
                // Comparison has only three results.
                const max = x.op === "prim" && x.i === 12 ? 2 : count;
                if (branch === choices.length) {
                  if (touched) throw new Stop("decision after caller access");
                  throw new Branch(x, Math.min(count, max));
                }
                arm = choices[branch++];
                if (arm < count) tests.set(x, arm);
              }
              arm = Math.min(arm, count);
              for (let j = 0; j < arm; j++) c = c.q;
              if (arm < count) c = c.p;
              else e = pair(math(1, x, num(count)), e);
            } else {
              if (x.k !== Kind.Num) throw new Stop("not a tag");
              let n = x.n;
              while (n && c.q.op === Op.Split) { n--; c = c.q; }
              if (n) e = pair(num(n - 1n), e);
              c = n ? c.q : c.p;
            }
            break;
          }
          case Op.Fix:
            e = pair(clos(c, project(e, false)), e);
            c = c.p;
            break;
          case Op.Prim: return math(c.i, project(e, false), project(e, true));
          case Op.Attempt: {
            let v: V | undefined;
            try { v = shortcut(c.i, e); }
            catch (err) {
              if (err instanceof Stop) {
                // These shortcuts always succeed on this outer shape.
                // Drop the unused environment under the arguments.
                const n = c.i === 20 ? 3 : [1, 3].includes(c.i) ? 2 : 0;
                if (!n) throw new Stop("attempt " + c.i);
                function trim(x: V, k: number): V {
                  if (k === 0) return zero;
                  if (x instanceof Expr || x.k !== Kind.Pair) throw new Stop("opaque operands");
                  return pair(trim(x.a, k - 1), x.b);
                }
                const arg = trim(e, n);
                const result = new Expr("native", c.i === 3, c.i, arg);
                // For encoded maps, lookup after insert observes the
                // most recent equal key. Remember at most two rows.
                const rows = arg.b instanceof Expr ? arg.b.writes : [];
                if (c.i === 20)
                  result.writes = [[arg.a.a.b, arg.a.b], ...rows.slice(0, 1)];
                if (c.i === 1) {
                  if (arg.b instanceof Expr) {
                    for (const [key, val] of arg.b.reads)
                      if (key === arg.a.b) return pair(num(1), val);
                  }
                  for (const [key, val] of rows) {
                    const hit = same(key, arg.a.b);
                    if (hit) return pair(num(1), val);
                    if (hit === undefined) break;
                  }
                }
                return result;
              }
              throw err;
            }
            if (v) return v;
            c = c.q;
            break;
          }
          case Op.Closed: e = zero; c = c.p; break;
          case Op.Memo: {
            c = c.p;
            if (e.open) break;
            let rows = bank.get(c);
            if (!rows) bank.set(c, rows = []);
            for (const row of rows) if (equal(row.arg, e, 32)) return row.value;
            // Even closed operands can yield dynamic residues. Never
            // cache a path choice or pass its expressions to a sibling.
            const before = branch;
            const value = go(c, e);
            if (branch !== before || value.open) { skipped++; return value; }
            if (rows.length === 128) rows.shift();
            rows.push({ arg: e, value });
            return value;
          }
        }
      }
      throw new Stop("unfold limit");
    }
    const out = go(root, pair(fixed, tree));
    if (touched) {
      // A local catch can need the entire trace and still stay inside.
      const end = field(out, 9);
      if (end.a.n === 1n && end.b.a.n === 0n) throw new Handoff("return");
      if (end.a.n === 1n && end.b.a.n === 2n) throw new Handoff("throw");
      throw new Stop("caller access inside method");
    }
    return { out, projections };
  }

  const entry = link(initial).block;
  for (const block of queue) {
    let forks = 0;
    function build(path: number[], regs: Map<V, number>): Path {
      const { lines, ref } = writer(regs);
      let exit: Exit;
      try {
        const { out, projections } = reduce(block.tree, path);
        const { block: target, from } = link(out);
        exit = { tag: "next", result: ref(out), actual: from.map(ref), block: target, copies: [] };
        // Core stops at half of a number, also where nothing uses the half. So one half stays, as the check.
        for (const [left, right] of projections.values())
          if (!(left && regs.has(left)) && !(right && regs.has(right))) ref((left ?? right)!);
      } catch (err) {
        if (err instanceof Handoff) {
          exit = { tag: "handoff", why: err.why };
        } else if (err instanceof Branch && ++forks <= 32 && err.count <= 16) {
          const test = ref(err.x);
          const arms = Array.from({ length: err.count + 1 }, (_, i) => build([...path, i], new Map(regs)));
          exit = { tag: "case", test, arms };
        } else {
          if (!(err instanceof Stop || err instanceof Branch)) throw err;
          const why = err instanceof Stop ? err.why : "fork limit";
          reasons.add(why);
          exit = { tag: "resume", why };
        }
      }
      instructions += lines.length + 1;
      return { lines, exit };
    }
    block.body = build([], new Map(block.args.map((x, i) => [x, i])));
  }
  instructions += allocate(queue);
  return { entry, blocks: queue.length, instructions, reasons: [...reasons], skipped };
}

// Give a value the same register on both sides of a jump whenever
// possible. Never identify two slots of the same block. Charge explicit
// copies for every remaining mismatch, including cycle breaking.
function allocate(blocks: Block[]) {
  function walk(p: Path, f: (p: Path) => void) {
    f(p);
    if (p.exit.tag === "case") for (const q of p.exit.arms) walk(q, f);
  }
  const parent: number[] = [], owners: Set<number>[] = [];
  function find(x: number): number {
    return x === parent[x] ? x : parent[x] = find(parent[x]);
  }
  blocks.forEach((b, i) => {
    let width = b.args.length;
    walk(b.body, p => { for (const l of p.lines) width = Math.max(width, l.dst + 1); });
    for (let j = 0; j < width; j++) {
      b.slots.push(parent.length);
      parent.push(parent.length);
      owners.push(new Set([i]));
    }
  });
  function join(a: number, b: number) {
    if (a === b) return;
    if (owners[a].size < owners[b].size) [a, b] = [b, a];
    for (const i of owners[b]) if (owners[a].has(i)) return;
    for (const i of owners[b]) owners[a].add(i);
    parent[b] = a;
  }
  for (const b of blocks) walk(b.body, ({ exit }) => {
    if (exit.tag !== "next") return;
    exit.actual.forEach((x, j) => {
      if (typeof x !== "number") throw Error("literal instead of register");
      join(find(b.slots[x]), find(exit.block.slots[j]));
    });
  });
  const names = new Map<number, number>();
  for (const b of blocks) b.slots = b.slots.map(x => {
    const root = find(x);
    if (!names.has(root)) names.set(root, names.size);
    return names.get(root)!;
  });
  let count = 0;
  for (const b of blocks) walk(b.body, ({ lines, exit }) => {
    const mapped = (x: Ref) => typeof x === "number" ? b.slots[x] : x;
    for (const l of lines) {
      l.a = mapped(l.a);
      l.b = mapped(l.b);
      l.dst = b.slots[l.dst];
    }
    if (exit.tag === "case") exit.test = mapped(exit.test);
    if (exit.tag !== "next") return;
    exit.result = mapped(exit.result);
    const pending = new Map<number, number>();
    exit.actual.forEach((x, j) => {
      const dst = exit.block.slots[j], src = mapped(x) as number;
      if (dst !== src) pending.set(dst, src);
    });
    exit.actual = [];
    while (pending.size) {
      const used = new Set(pending.values());
      const free = [...pending.keys()].find(i => !used.has(i));
      if (free !== undefined) {
        exit.copies.push([free, pending.get(free)!]);
        pending.delete(free);
      } else {
        const saved = pending.keys().next().value!;
        exit.copies.push([names.size, saved]);
        for (const [dst, src] of pending) if (src === saved) pending.set(dst, names.size);
      }
    }
    count += exit.copies.length;
  });
  return count;
}

// Bind the entry registers once. The caller supplies an instance of the
// template. A resume transfers control, before this move, to ordinary Core.
export function start(program: Program, tree: V) {
  const inputs = new Map<V, V>();
  function visit(v: V, x: V) {
    if (!v.open) return;
    inputs.set(v, x);
    if (!(v instanceof Expr)) { visit(v.a, x.a); visit(v.b, x.b); }
  }
  visit(program.entry.tree, tree);
  // Bind the extra registers by lookup. Check the closed parts too.
  // If a row is absent or differs, decline on the unchanged input.
  let lookups = 0, declined = false;
  function match(v: V, x: V): boolean {
    if (!v.open) return equal(v, x);
    if (inputs.has(v)) return equal(inputs.get(v)!, x);
    inputs.set(v, x);
    if (v instanceof Expr) return !v.natural || x.k === Kind.Num;
    return x.k === Kind.Pair && match(v.a, x.a) && match(v.b, x.b);
  }
  for (const v of program.entry.args) {
    if (!(v instanceof Expr)) continue;
    for (const [key, row] of v.reads) {
      const k = inputs.get(key);
      if (!k) throw Error("map key must be an entry argument");
      lookups++;
      const found = shortcut(1, pair(pair(zero, k), inputs.get(v)!));
      if (!found?.a.n || !match(row, found.b)) declined = true;
    }
  }
  const args: V[] = [];
  program.entry.args.forEach((x, j) => args[program.entry.slots[j]] = inputs.get(x)!);
  return { block: program.entry, args, declined, lookups, handoff: undefined as Handoff["why"] | undefined };
}

export function execute(cursor: ReturnType<typeof start>, t: Counts) {
  if (cursor.declined) return;
  const regs = cursor.args;
  const get = (r: Ref) => typeof r === "number" ? regs[r] : r;
  let p = cursor.block.body;
  for (;;) {
    for (const line of p.lines) {
      const a = get(line.a), b = get(line.b);
      t.ops++;
      switch (line.op) {
        case "pair": regs[line.dst] = pair(a, b); break;
        case "prim": regs[line.dst] = num(calc(line.i, a.n, b.n)); break;
        case "native": {
          nativeRead(t, line.i, a);
          const v = shortcut(line.i, a);
          if (!v) throw Error("shortcut declined");
          regs[line.dst] = v;
          break;
        }
        case "left": case "right":
          inspect(t, a);
          if (a.k !== Kind.Pair) return;
          t.env++;
          regs[line.dst] = line.op === "left" ? a.a : a.b;
          break;
        default: throw Error("bad instruction");
      }
    }
    t.ops++;
    const exit = p.exit;
    if (exit.tag === "handoff") {
      cursor.handoff = exit.why;
      return;
    }
    if (exit.tag === "resume") return;
    if (exit.tag === "next") {
      const result = get(exit.result);
      for (const [dst, src] of exit.copies) regs[dst] = regs[src];
      t.passed += exit.copies.length;
      t.ops += exit.copies.length;
      cursor.block = exit.block;
      return result;
    }
    const n = get(exit.test).n, end = exit.arms.length - 1;
    p = exit.arms[n < BigInt(end) ? Number(n) : end];
  }
}
