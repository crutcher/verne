// Fuse moves between back edges. The old path is kept for short budgets.
// The new path has a tree of tests followed by parallel assignments.
import { strict as assert } from "node:assert";
import { recover } from "./recover";
import { type V, field } from "../melt/values";
import { type Program } from "../melt/specialise";
import { ended } from "../melt/baseline";
import { stack } from "../melt/check";
import { type Tree, type Expr, type Arg, type Bin, prim, less, parts, scalar, textEq, width, bound } from "./words";

export type Block = Program["entry"];
type Path = Block["body"];
export type SetReg = { dst: number; op: "mov" | Bin["op"]; a: Arg; b: Arg };
export type Recipe = V | number | { a: Recipe; b: Recipe };
export type Put = { op: "put"; shape: Recipe; words: Arg[] };
export type Edge = { tag: "go"; costs: number[]; ops: (SetReg | Put)[]; to: Block };
export type Plan = Edge | { tag: "if"; test: SetReg[]; yes: Plan; no: Plan };
export const hole = (x: V) => "op" in x;
export const opaque = (x: V) => hole(x) && !("natural" in x && x.natural);
export const slot = (b: Block, x: V) => b.slots[b.args.indexOf(x)];
export const pc = (b: Block) => Number(field(stack(b.tree).b.a, 1).n);
// The pre-delivery state of a method with arbitrary callers is a stop.
export const terminal = (b: Block) => ended(b.tree) || b.body.exit.tag === "handoff";

function heads(p: Program, delivery: boolean) {
  const cuts = new Set([p.entry]), seen = new Set(cuts);
  for (const b of seen) {
    if (terminal(b)) continue;
    function visit({ exit: x }: Path) {
      if (x.tag === "case") return x.arms.forEach(visit);
      if (x.tag === "handoff") return; // May disappear on constant folding.
      assert(x.tag === "next", "needs a closed graph");
      const t = x.block;
      seen.add(t);
      if (delivery && ended(t.tree)) cuts.add(b);
      if (terminal(t) || (stack(b.tree).b.a.a === stack(t.tree).b.a.a && pc(t) <= pc(b)))
        cuts.add(t);
    }
    visit(b.body);
  }
  return cuts;
}

// Lower expressions to register instructions. Read all sources before
// overwriting them, breaking a cycle with a temporary if necessary.
function lower() {
  const ops: (SetReg | Put)[] = [], pending = new Map<number, SetReg>();
  const known = new Map<Expr, number>();
  let temp = 0;
  function emit(x: Expr, dst?: number): Arg {
    if (typeof x !== "object") return x;
    if (known.has(x)) return known.get(x)!;
    const { op } = x;
    assert(op !== "cmp" && op !== "minus" && op !== "log", "unlowered natural " + op);
    if ((op === "plus" && x.b !== 1n) || op === "mul")
      assert(bound(x) < width, "wide natural " + op);
    const a = emit(x.a), b = emit(x.b), d = dst ?? --temp;
    const line = { op, a, b, dst: d };
    if (dst === undefined) ops.push(line);
    else pending.set(d, line);
    if (dst === undefined) known.set(x, d);
    return d;
  }
  function assign(dst: number, x: Expr) {
    if (typeof x === "object" && !known.has(x)) {
      emit(x, dst);
      return;
    }
    const a = emit(x);
    if (a !== dst) pending.set(dst, { dst, op: "mov", a, b: 0n });
  }
  function put(tree: Tree) {
    const words: Arg[] = [];
    function save(x: Tree): Recipe {
      if (typeof x === "object" && "k" in x) return x;
      if (typeof x === "object" && "a" in x && !("op" in x))
        return { a: save(x.a), b: save(x.b) };
      return words.push(emit(scalar(x))) - 1;
    }
    ops.push({ op: "put", shape: save(tree), words });
  }
  function finish() {
    while (pending.size) {
      const rows = [...pending.values()];
      const free = rows.find(l => !rows.some(r => l !== r && (r.a === l.dst || r.b === l.dst)));
      if (free) {
        ops.push(free);
        pending.delete(free.dst);
      } else {
        const a = rows[0].dst;
        ops.push({ dst: --temp, op: "mov", a, b: 0n });
        for (const r of rows) {
          if (r.a === a) r.a = temp;
          if (r.b === a) r.b = temp;
        }
      }
    }
    return ops;
  }
  return { emit, put, assign, finish };
}

export function sink(p: Program, single = false, delivery = false) {
  const queue = new Set([p.entry]);
  const rows = new Map<Edge, Map<number, Expr>>();
  const cuts = heads(p, delivery), plans = new Map<Block, Plan>();
  // Each edge can forward just one heap. Its only dynamic operation
  // here is put. The first pass already forwarded every read.
  function build(b: Block, q: Path, regs: Map<number, Tree>, costs: number[],
                 stores: Tree[], work = 0, positive?: Expr): Plan {
    assert(costs.length < p.blocks, "cycle without a cut");
    const get = (x: number | V): Tree => typeof x === "number" ? regs.get(x)! : x;
    for (const l of q.lines) {
      const a = get(l.a), y = get(l.b);
      let v: Tree;
      if (l.op === "pair") v = { a, b: y };
      else if (l.op === "prim") {
        const word = scalar(a);
        if (l.i === 11 && typeof word !== "bigint")
          assert(word === positive && bound(word) < width, "log needs a positive word");
        v = prim(l.i, word, scalar(y));
      }
      else if (l.op === "native" && l.i === 3) v = textEq(a);
      else {
        assert(l.op === "native" && l.i === 20);
        assert.deepEqual(parts(a).b, { heap: stores.length });
        stores = [...stores, parts(a).a];
        v = { heap: stores.length };
      }
      regs.set(l.dst, v);
    }
    const x = q.exit;
    work += q.lines.length + 1;
    if (x.tag === "case") {
      const test = scalar(get(x.test));
      const arm = (i: number, nonzero = positive): Plan =>
        build(b, x.arms[i], new Map(regs), costs, stores, work, nonzero);
      if (typeof test === "bigint") return arm(Math.min(Number(test), x.arms.length - 1));
      const code = lower();
      if (x.arms.length === 3) {
        const [u, v] = x.arms;
        assert(typeof test === "object" && test.op === "cmp");
        if (test.b === 0n) {
          // No natural is negative. Zero and positive are arms 1 and 2.
          code.emit({ op: "eq", a: test.a, b: 0n });
          return { tag: "if", test: code.finish() as SetReg[], yes: arm(1), no: arm(2, test.a) };
        }
        assert(u.exit.tag === "next" && v.exit.tag === "next" && u.exit.block === v.exit.block);
        assert.deepEqual(u, v);
        code.emit(less(test));
      } else {
        assert(x.arms.length === 2 && typeof test === "object" && test.op === "eq");
        code.emit(test);
      }
      const yes = x.arms.length === 3 ? 0 : 1;
      return { tag: "if", test: code.finish() as SetReg[], yes: arm(yes), no: arm(x.arms.length - 1 - yes) };
    }
    assert(x.tag === "next", "conditional handoff needs a cut before the test");
    for (const [dst, src] of x.copies) regs.set(dst, get(src));
    const to = x.block;
    costs = [...costs, work + x.copies.length];
    if (!single && !cuts.has(to)) return build(to, to.body, regs, costs, stores);
    const code = lower();
    const row = new Map<number, Expr>();
    stores.forEach(code.put);
    assert.deepEqual(get(slot(to, to.tree.a)), { heap: stores.length });
    for (const v of to.args) if (hole(v) && v !== to.tree.a) {
      const d = slot(to, v);
      row.set(d, scalar(get(d)));
      code.assign(d, row.get(d)!);
    }
    const edge: Edge = { tag: "go", costs, ops: code.finish(), to };
    rows.set(edge, row);
    queue.add(to);
    return edge;
  }

  for (const b of queue) {
    if (terminal(b)) continue;
    const regs = new Map<number, Tree>();
    function shape(x: V): Tree {
      if (!x.open) return x;
      const r = slot(b, x);
      if (!regs.has(r)) regs.set(r, hole(x) ? (x === b.tree.a ? { heap: 0 } : r) : { a: shape(x.a), b: shape(x.b) });
      return regs.get(r)!;
    }
    b.args.forEach(shape);
    plans.set(b, build(b, b.body, regs, [], []));
  }
  const usesLog = [...rows.keys()].some(e => e.ops.some(l => l.op === "put"));
  // A separate consumer reads every live word before doing the final
  // move. Do not defer recovery into that move.
  const pinned = new Set<Block>();
  if (delivery) for (const [b, t] of plans)
    if (t.tag === "go" && ended(t.to.tree)) pinned.add(b);
  return { plans, usesLog, restores: single ? new Map<Block, SetReg[]>() : recover(p.entry, plans, rows, pinned) };
}
