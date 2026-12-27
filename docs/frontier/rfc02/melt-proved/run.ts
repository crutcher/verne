// The semantics in src/Residual.antt, for the one-move graphs in this
// experiment. This runner tests progress. Only the Rattle verdict checks
// the certificate, and neither relies on a sample to prove a jump.
import { strict as assert } from "node:assert";
import { type V, Kind, num, one, pair, clos, calc, equal, field, zero } from "../melt/values";
import { type Counts, inspect, nativeRead } from "../melt/counter";
import { shortcut } from "../melt/native";
import { items, text, value } from "../melt/entry";
import { stack } from "../melt/check";
import { ended } from "../melt/baseline";
import { type Block, type Body, isReg, storeLimit } from "./emit";

type Regs = { ns: V[]; vs: V[] };
function build(r: Regs, t: V): V {
  if (!t.open) return t;
  if (isReg(t)) return (t.natural ? r.ns : r.vs)[t.i] ?? zero;
  if (t.k === Kind.Pair) return pair(build(r, t.a), build(r, t.b));
  return clos(t.c, build(r, t.a));
}

// Every premise, including the declared storage type and aliases, is
// checked against the actual heap before the graph runs. On later jumps
// the certificate proves them. Check those too during the experiment.
function premises(block: Block, r: Regs, bind?: (t: V, x: V) => void, bounded?: Set<number>) {
  for (const f of block.facts) {
    assert(f.tag === "row");
    const x = shortcut(1, pair(pair(zero, build(r, f.k)), build(r, f.heap)));
    assert(x && x.a.n === one.n, "missing heap row");
    if (bind) {
      bind(f.value, x.b);
      if (f.element) {
        const cells = items(field(x.b, 3));
        if (bounded?.has(f.origin!) && cells.length > storeLimit) throw Error("store capacity");
        for (const cell of cells) {
          assert(cell.a.n && field(cell.b, 2).k === Kind.Num &&
            equal(cell.b, value(f.element, field(cell.b, 2))), "expected a bit pattern");
        }
      }
    }
    assert(equal(build(r, f.value), x.b), "row mismatch");
  }
}

export function enter(block: Block, state: V, bounded: Set<number>) {
  const r: Regs = { ns: [], vs: [] };
  function bind(t: V, x: V) {
    if (!t.open) return;
    if (isReg(t)) {
      if (t.natural) assert(x.k === Kind.Num);
      const regs = t.natural ? r.ns : r.vs;
      if (regs[t.i]) assert(equal(regs[t.i], x));
      regs[t.i] = x;
    } else {
      assert(t.k === Kind.Pair && x.k === Kind.Pair);
      bind(t.a, x.a);
      bind(t.b, x.b);
    }
  }
  bind(block.state, state);
  premises(block, r, bind, bounded);
  assert(equal(build(r, block.state), state), "entry mismatch");
  return { block, r };
}

export function step(cursor: ReturnType<typeof enter>, counts: Counts) {
  const r = cursor.r, get = (v: V) => build(r, v);
  let body = cursor.block.body;
  for (;;) {
    counts.ops++;
    switch (body.tag) {
      case "leave": return { why: body.why };
      case "jump": {
        assert.equal(body.moves.length, 1);
        cursor.r = { ns: body.ns.map(get), vs: body.vs.map(get) };
        cursor.block = body.block;
        premises(cursor.block, cursor.r);
        return { state: build(cursor.r, cursor.block.state) };
      }
      case "down": {
        const n = r.ns[body.from].n;
        if (n) r.ns[body.to] = num(n - 1n);
        body = n ? body.no : body.yes;
        break;
      }
      case "line": {
        const l = body.line;
        switch (l.tag) {
          case "arith": r.ns[l.to] = num(calc(l.op, get(l.a).n, get(l.b).n)); break;
          case "unpair": {
            const v = r.vs[l.from];
            inspect(counts, v);
            if (v.k !== Kind.Pair) return { why: "pair guard" };
            r.vs[l.l] = v.a;
            r.vs[l.r] = v.b;
            break;
          }
          case "unnum": {
            const v = r.vs[l.from];
            if (v.k !== Kind.Num) return { why: "number guard" };
            r.ns[l.to] = v;
            break;
          }
          case "scan": case "verify": {
            const arg = get(l.e);
            nativeRead(counts, l.op, arg);
            const v = shortcut(l.op, arg);
            if (!v) return { why: "declined scan " + l.op };
            if (l.tag === "scan") r.vs[l.to] = v;
            else if (!equal(v, get(l.expected))) return { why: "lookup guard " + l.op };
            break;
          }
        }
        body = body.rest;
        break;
      }
    }
  }
}

export function location(block: Block) {
  const frames: string[] = [];
  for (let xs = stack(block.state); !isReg(xs) && xs.a.n; xs = xs.b.b) {
    const fr = xs.b.a;
    frames.push(text(fr.a.a) + "@" + field(fr, 1).n);
  }
  return frames.reverse().join(" > ");
}

// Blocks are discovered breadth first. Include unsampled exits. A cmp
// produces 0, 1 or 2, so only its fourth arm is impossible.
export function audit(blocks: Block[]) {
  let first = "", handoffs = 0, instructions = 0;
  for (const b of blocks) {
    function stop(why: string) { first ||= why + " at " + location(b); }
    if (ended(b.state)) {
      const end = field(b.state, 9).b;
      stop(end.a.n === 3n ? "definition stop " + text(end.b.a.b.a) : "unexpected end");
    }
    if (field(field(b.state, 6).b.a.b, 1).a.n === 2n) stop("host request");
    function visit(path: Body) {
      instructions++;
      switch (path.tag) {
        case "line": visit(path.rest); break;
        case "down": visit(path.yes); visit(path.no); break;
        case "leave":
          if (path.why === "return" || path.why === "throw") handoffs++;
          else if (path.why !== "no such order") stop(path.why);
          break;
      }
    }
    visit(b.body);
  }
  if (!handoffs) first ||= "no handoff";
  return { first, instructions, handoffs };
}
