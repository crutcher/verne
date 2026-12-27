// Specialise a repeated Core call. Parameters are opaque trees or numbers.
// A block accepts one exact pattern of pairs with parameters at the holes.
// It returns a complete tree and transfers registers to the next block.
import { type Code, type V, Kind, Op, form, code, zero, one, nil, cons, num, pair, clos, calc, equal, field } from "./values";
import { inspect, nativeRead, type Counts } from "./counter";
import { shortcut } from "./native";
import { value, some, set, tag, named } from "./entry";
import { setArgs, setAt, repeatArgs } from "./lists";
import { widen } from "./liveness";
import { integerBits } from "./rounding";
import { fresh, nextKey } from "./freshness";
import { written } from "./reference";

class Stop {
  constructor(readonly why: string) {}
}
type Action = "arg" | "left" | "right" | "prim" | "pair" | "native" | "load" | "store" | "reload" | "copy" | "repeat" | "round"
  | "written" | "identity";
class Expr implements V {
  open = true;
  callers = false;
  mark = 0;
  c!: Code;
  writes: [V, V][] = [];
  // Simultaneous observations of this exact map. Keys may alias.
  reads: [V, V][] = [];
  // A prefix of rows allocated since entry. Freshness makes each
  // disjoint from every other row, including all the input rows.
  owned = 0;
  // Only a checked list of present word cells has an extent. A strict
  // comparison with that length can justify a later cell access.
  extent?: V;
  element: "Int64" | "UInt64" | "UInt8" = "Int64";
  below?: V;
  previous?: Expr;
  constructor(readonly op: Action, readonly natural: boolean, readonly i = 0,
              readonly a: V = zero, readonly b: V = zero) {}
  // A shortcut can transport an unknown. If it needs to inspect it,
  // abandon the reduction. Never guess what a native would return.
  get k(): Kind { throw new Stop("shape"); }
  get n(): bigint { throw new Stop("number"); }
}
export const parameter = (natural = false): V => new Expr("arg", natural);
export function cells(element: "Int64" | "UInt64"): V {
  const xs = new Expr("arg", false);
  xs.extent = parameter(true);
  xs.element = element;
  return xs;
}
// Keys come from arguments or earlier checked rows. Templates have fresh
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

const bits = (element: Expr["element"], n: V) => element === "UInt8" ? tag(10, named(18), n) : value(element, n);
function wordCell(x: V, element: Expr["element"]) {
  if (x instanceof Expr || x.k !== Kind.Pair || x.b instanceof Expr || x.b.k !== Kind.Pair ||
      x.b.b instanceof Expr || x.b.b.k !== Kind.Pair ||
      x.b.b.b instanceof Expr || x.b.b.b.k !== Kind.Pair) return false;
  const n = x.b.b.b.a;
  return (n instanceof Expr ? n.natural : n.k === Kind.Num) && same(x, some(bits(element, n))) === true;
}

function repeated(n: bigint, x: V) {
  let xs = nil;
  while (n-- > 0n) xs = cons(x, xs);
  return xs;
}

// The quoted conversion is passed around as a curried function. Use a
// private node as the body of three lambdas. It never enters the graph.
const convert = code(Op.Id);
const rounding = code(Op.Lam, 0, code(Op.Lam, 0, code(Op.Lam, 0, convert)));
const quotient = code(Op.Id), remainder = code(Op.Id);
const signed = (op: Code) => code(Op.Lam,0,code(Op.Lam,0,code(Op.Lam,0,op)));
const divide = signed(quotient), modulo = signed(remainder);

// A single replacement in one observed store preserves the row's
// metadata and length. Another store may be the very same one. Load its
// cells from the new heap. A vector header cannot be that store because
// both object types were checked on the same heap.
function observeWrite(heap: Expr, key: V, row: V, next: Expr, allocating = false) {
  if (allocating) {
    // Bound the number of remembered allocations, even in a loop.
    // Losing a row costs a lookup. The heap itself retains every row.
    next.writes = [];
    next.owned = Math.min(4,heap.owned + 1);
    next.reads = [[key,row], ...heap.reads.slice(0,next.owned-1), ...heap.reads.slice(heap.owned)];
    return;
  }
  for (let i=0; i<heap.owned; i++) {
    if (!same(heap.reads[i][0],key)) continue;
    next.writes = [];
    next.owned = heap.owned;
    next.reads = heap.reads.slice();
    next.reads[i] = [key,row];
    return;
  }
  const old = heap.reads.find(([k]) => k === key)?.[1];
  if (!old || row instanceof Expr || row.k !== Kind.Pair) return;
  const xs = field(old, 3);
  if (!(xs instanceof Expr && xs.extent) || row.b instanceof Expr || row.b.b instanceof Expr ||
      row.b.b.b instanceof Expr) return;
  const ys = field(row, 3);
  if (!(ys instanceof Expr && ys.op === "store" && ys.a === xs && ys.extent) ||
      !same(row, set(old, 3, ys))) return;
  next.writes = [];
  next.owned = heap.owned;
  next.reads = heap.reads.map(([k, r], i) => {
    if (i < heap.owned) return [k,r];
    if (k === key) return [key, row];
    const data = field(r, 3);
    if (!(data instanceof Expr && data.extent)) return [k, r];
    const fresh = new Expr("reload", false, 0, next, k);
    fresh.extent = data.extent;
    fresh.element = data.element;
    return [k, set(r, 3, fresh)];
  });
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
  describe(x: V, bounds = new Map<V, V>()) {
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
        if (v.extent) {
          tags.push(v.element);
          arg.element = v.element;
          arg.extent = visit.call(this, v.extent);
        }
        tags.push("w" + v.writes.length);
        for (const [k, val] of v.writes) arg.writes.push([visit.call(this, k), visit.call(this, val)]);
        if (v.reads.length) {
          arg.owned = v.owned;
          if (v.owned) tags.push("owned" + v.owned);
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
    // Forget a relation when either end stops being live.
    from.forEach((v, i) => {
      if (!(v instanceof Expr)) return;
      const limit = bounds.get(v) ?? v.below;
      if (limit && seen.has(limit)) {
        const j = seen.get(limit)!;
        tags.push(i + "<" + j);
        (to[i] as Expr).below = to[j];
      }
      if (!v.previous) return;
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
export type Program = { entry: Block; blocks: number; instructions: number; reasons: string[]; skipped: number; checkFresh?: boolean };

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

type Options = { storage?: boolean; wide?: boolean; lists?: boolean; numeric?: boolean; repair?: boolean };
export function specialise(root: Code, fixed: V, initial: V,
                           { storage, wide, lists, numeric, repair }: Options = {}): Program {
  const bank = new Map<Code, { arg: V; value: V }[]>();
  const shapes = new Patterns(), known = new Map<string, Block>(), queue: Block[] = [];
  const reasons = new Set<string>();
  let instructions = 0, skipped = 0, checkFresh = false;

  function link(v: V, bounds?: Map<V, V>, split = false) {
    const widened = wide && bounds ? widen(v, x =>
      x instanceof Expr ? x : new Expr("copy", false, 0, x),
      split ? x => new Expr("copy", true, 0, x) : undefined) : undefined;
    const { tree, key, from, to } = shapes.describe(widened?.state ?? v, bounds);
    if (widened) from.forEach((x, i) => {
      const old = widened.aliases.get(x);
      if (old) from[i] = old.open ? old : new Expr("copy", false, 0, old);
    });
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
    // Intern repeated arithmetic in this reduction only. In particular
    // the sign test for a quotient and the sign test for a magnitude
    // then choose the same arm. Closed naturals compare by value.
    type Operand = V | bigint;
    const shared = new Map<number,Map<Operand,Map<Operand,Expr>>>();
    function operation(i: number, x: V, y: V) {
      if (!repair) return new Expr("prim",true,i,x,y);
      const a = x.open ? x : x.n, b = y.open ? y : y.n;
      if (!shared.has(i)) shared.set(i,new Map());
      const xs = shared.get(i)!;
      if (!xs.has(a)) xs.set(a,new Map());
      const ys = xs.get(a)!;
      if (!ys.has(b)) ys.set(b,new Expr("prim",true,i,x,y));
      return ys.get(b)!;
    }
    const bounds = new Map<V, V>();
    const lengths = new Set<V>();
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
      if (x.open || y.open || (i === 4 && !(repair && y.n === 2n))) {
        const z = operation(i,x,y);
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
          case Op.Id: {
            if (c === quotient || c === remainder) {
              // Bits.sdiv and srem only. The guards for division by
              // zero and overflow remain outside these closed terms.
              // Natural subtraction saturates. Each magnitude is the
              // smaller distance to zero or 2^width.
              const width = e.a.a.b, a = e.a.b, b = e.b;
              const span = math(5,num(2),width), half = math(5,num(2),math(1,width,one));
              const magnitude = (x: V) => math(7,x,math(1,span,x));
              const sign = (x: V) => math(7,one,math(12,x,half));
              const negative = c === quotient ? math(8,sign(a),sign(b)) : sign(a);
              const n = math(c === quotient ? 3 : 4,magnitude(a),magnitude(b));
              const pos = math(4,n,span), neg = math(4,math(1,span,pos),span);
              return math(0,math(2,negative,neg),math(2,math(1,one,negative),pos));
            }
            if (c !== convert) return e;
            const size = e.a.a.b, sign = e.a.b, n = e.b;
            if (size.open) throw new Stop("dynamic format");
            const format = Number(size.a.n);
            return sign.open || n.open ? new Expr("round", true, format, sign, n)
              : num(integerBits(format, sign.n, n.n));
          }
          case Op.Left: case Op.Right: return project(e, c.op === Op.Right);
          case Op.Access:
            for (let n = c.i; n; n--) e = project(e, false);
            return project(e, true);
          case Op.Seq: e = go(c.p, e); c = c.q; break;
          case Op.Fork: return pair(go(c.p, e), go(c.q, e));
          case Op.Lam: return clos(c.p, e);
          case Op.Applied: case Op.Call: {
            if (repair && c.op === Op.Applied && c.p.op === Op.Closed && form(c.p.p) === "reference") {
              const r = go(c.q,e);
              return r.open ? new Expr("written",false,0,r) : written(r);
            }
            // For positive n, log2(n xor (n - 1)) counts trailing
            // zeroes. At zero the bounded fold returns the full bound.
            if (numeric && c.op === Op.Applied) {
              if (c.p.op === Op.Closed && form(c.p.p) === "size") {
                const n = go(c.q, e);
                return math(0, math(11, n, zero), math(7, n, one));
              }
              if (c.p.op === Op.Applied && c.p.p.op === Op.Closed && form(c.p.p.p) === "trailing") {
                const k = go(c.p.q, e), n = go(c.q, e);
                const count = math(11, math(8, n, math(1, n, one)), zero);
                return math(0, math(7, k, count), math(2, k, math(1, one, math(7, n, one))));
              }
            }
            const fill = lists && repeatArgs(c);
            if (fill) {
              const n = go(fill.count, e), item = go(fill.item, e);
              const x = fill.mapper ? go(fill.mapper, pair(zero, item)) : item;
              if (!n.open && n.n <= 1024n) return repeated(n.n, x);
              const xs = new Expr("repeat", false, 0, n, x);
              for (const kind of ["Int64", "UInt64", "UInt8"] as const) {
                if (!wordCell(x, kind)) continue;
                xs.extent = n;
                xs.element = kind;
                break;
              }
              return xs;
            }
            const update = storage && setArgs(c);
            if (update) {
              const xs = go(update[0], e);
              if (xs instanceof Expr && xs.extent) {
                const i = go(update[1], e), cell = go(update[2], e);
                if (!wordCell(cell, xs.element)) throw new Stop("different cell type");
                const result = new Expr("store", false, 0, xs, pair(i, cell));
                result.extent = xs.extent;
                result.element = xs.element;
                return result;
              }
            }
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
                if (arm < count || (repair && x.op === "prim" && x.i === 12 && count === 2))
                  tests.set(x, arm);
                // ltb i n lowers to compare (i + 1) n, accepting less
                // and equal. A default arm need not be an exact tag.
                if (x.op === "prim" && x.i === 12 && arm < count && lengths.has(x.b)) {
                  if (arm === 0) bounds.set(x.a, x.b);
                  if (arm <= 1 && x.a instanceof Expr && x.a.previous) bounds.set(x.a.previous, x.b);
                }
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
                if (storage && c.i === 15 && e.b instanceof Expr && e.b.extent) {
                  lengths.add(e.b.extent);
                  return e.b.extent;
                }
                if (storage && form(c) === "nth" && e.a.b instanceof Expr && e.a.b.extent) {
                  const xs = e.a.b, i = e.b;
                  const known = bounds.get(i) ?? (i instanceof Expr ? i.below : undefined);
                  if (known !== xs.extent) {
                    const cmp = math(12, i, xs.extent!);
                    if (cmp instanceof Expr) {
                      if (touched) throw new Stop("decision after caller access");
                      if (branch === choices.length) throw new Branch(cmp, 1);
                      if (choices[branch++]) return nil;
                      bounds.set(i, xs.extent!);
                    } else if (cmp.n !== 0n) return nil;
                  }
                  return some(some(bits(xs.element, new Expr("load", true, 0, xs, i))));
                }
                // On a known list, let the index operation's own
                // recursive code test the index and the end of the list.
                if (lists && form(c) === "nth" && !(e.a.b instanceof Expr) && e.b instanceof Expr) {
                  c = c.q;
                  break;
                }
                // Equal prefixes of the two texts cancel. Two
                // written references then need only one key test.
                if (repair && c.i === 3 && !(e.a instanceof Expr)) {
                  let x = e.a.b, y = e.b;
                  while (!(x instanceof Expr) && !(y instanceof Expr) &&
                      x.a?.n === 1n && y.a?.n === 1n && same(x.b.a,y.b.a)) {
                    x = x.b.b;
                    y = y.b.b;
                  }
                  if (x instanceof Expr && x.op === "written" && y instanceof Expr && y.op === "written") {
                    const eq = same(x.a,y.a);
                    return eq === undefined ? new Expr("identity",true,0,x.a,y.a) : eq ? one : zero;
                  }
                }
                // The offset of a MemoryRef follows the written key.
                const append = repair && c.i === 9 && !(e.a instanceof Expr) &&
                  e.a.b instanceof Expr && e.a.b.op === "written";
                // These shortcuts always succeed on this outer shape.
                // Drop the unused environment under the arguments.
                const n = c.i === 20 ? 3 : [1, 3].includes(c.i) || append ? 2 : 0;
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
                if (c.i === 20) {
                  const key = arg.a.a.b;
                  const older = lists ? rows.filter(([k]) => !same(k, key)) : rows;
                  result.writes = [[key, arg.a.b], ...older.slice(0, 1)];
                  if (storage && arg.b instanceof Expr) {
                    const allocation = repair && arg.b === tree.a && same(key,nextKey(tree)) === true;
                    if (allocation) checkFresh = true;
                    observeWrite(arg.b,key,arg.a.b,result,allocation);
                  }
                }
                if (c.i === 1) {
                  if (arg.b instanceof Expr) {
                    for (const [key, val] of arg.b.reads)
                      if (same(key, arg.a.b)) return pair(num(1), val);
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
          case Op.Closed:
            e = zero;
            c = numeric && form(c.p) === "number" ? rounding :
                repair && form(c.p) === "quotient" ? divide :
                repair && form(c.p) === "remainder" ? modulo : c.p;
            break;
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
    return { out, bounds };
  }

  const entry = link(initial).block;
  for (const block of queue) {
    let forks = 0;
    function build(path: number[], regs: Map<V, number>): Path {
      const { lines, ref } = writer(regs);
      let exit: Exit;
      try {
        const { out, bounds } = reduce(block.tree, path);
        const { block: target, from } = link(out, bounds, path.length !== 0);
        exit = { tag: "next", result: ref(out), actual: from.map(ref), block: target, copies: [] };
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
  return { entry, blocks: queue.length, instructions, reasons: [...reasons], skipped, checkFresh };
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
  let lookups = 0, declined = !!program.checkFresh && !fresh(tree);
  function match(v: V, x: V): boolean {
    if (!v.open) return equal(v, x);
    if (inputs.has(v)) return equal(inputs.get(v)!, x);
    inputs.set(v, x);
    if (v instanceof Expr) {
      if (v.extent) {
        let n = 0;
        while (x.k === Kind.Pair && x.a.n === 1n && x.b.k === Kind.Pair) {
          if (!wordCell(x.b.a, v.element)) return false;
          n++;
          x = x.b.b;
        }
        return equal(x, nil) && match(v.extent, num(n));
      }
      return !v.natural || x.k === Kind.Num;
    }
    return x.k === Kind.Pair && match(v.a, x.a) && match(v.b, x.b);
  }
  for (const v of program.entry.args) {
    if (!(v instanceof Expr)) continue;
    for (const [key, row] of v.reads) {
      if (declined) break;
      const k = key.open ? inputs.get(key) : key;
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

export function execute(cursor: ReturnType<typeof start>, t: Counts, count?: (op: string) => void) {
  if (cursor.declined) return;
  const regs = cursor.args;
  const get = (r: Ref) => typeof r === "number" ? regs[r] : r;
  let p = cursor.block.body;
  for (;;) {
    for (const line of p.lines) {
      count?.(line.op === "native" ? "native" + line.i : line.op);
      const a = get(line.a), b = get(line.b);
      t.ops++;
      switch (line.op) {
        case "pair": regs[line.dst] = pair(a, b); break;
        case "copy": regs[line.dst] = a; break;
        case "written": regs[line.dst] = written(a); break;
        case "identity": regs[line.dst] = equal(a,b) ? one : zero; break;
        case "load": {
          inspect(t, a);
          let xs = a;
          for (let i = b.n; i && xs.a.n; i--) xs = xs.b.b;
          if (!xs.a.n) throw Error("lost cell bound");
          regs[line.dst] = field(xs.b.a.b, 2);
          break;
        }
        case "store": inspect(t, a); regs[line.dst] = setAt(a, b); break;
        case "repeat": regs[line.dst] = repeated(a.n, b); break;
        case "round": regs[line.dst] = num(integerBits(line.i, a.n, b.n)); break;
        case "reload": {
          inspect(t, a);
          const row = shortcut(1, pair(pair(zero, b), a));
          if (!row?.a.n) throw Error("lost storage");
          regs[line.dst] = field(row.b, 3);
          break;
        }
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
          t.env++;
          regs[line.dst] = line.op === "left" ? a.a : a.b;
          break;
        default: throw Error("bad instruction");
      }
    }
    t.ops++;
    const exit = p.exit;
    count?.(exit.tag);
    if (exit.tag === "handoff") {
      cursor.handoff = exit.why;
      return;
    }
    if (exit.tag === "resume") return;
    if (exit.tag === "next") {
      const result = get(exit.result);
      for (const [dst, src] of exit.copies) { regs[dst] = regs[src]; count?.("copy"); }
      t.passed += exit.copies.length;
      t.ops += exit.copies.length;
      cursor.block = exit.block;
      return result;
    }
    const n = get(exit.test).n, end = exit.arms.length - 1;
    p = exit.arms[n < BigInt(end) ? Number(n) : end];
  }
}
