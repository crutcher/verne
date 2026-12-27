// Direct evaluator of machine.Core. An instruction is a visited Code
// constructor, including an operand consumed by instant. Count the fuel
// separately. In particular a chain of split nodes takes one enter tick.
import { type Code, type V, Kind, Op, zero, num, pair, clos, calc, isPair, field, equal } from "./values";
import { shortcut } from "./native";

export function stats() {
  return { ops: 0, ticks: 0, env: 0, code: 0, defs: 0, index: 0, native: 0, passed: 0 };
}
export type Counts = ReturnType<typeof stats>;

// Colour table spines, records and bodies, leaving shared atoms alone.
// Only inspection counts. Carrying a pointer through a move is free.
export function markTables(state: V) {
  function spine(xs: V, kind: number, visit?: (x: V) => void) {
    while (isPair(xs.b)) {
      xs.mark = xs.b.mark = kind;
      visit?.(xs.b.a);
      xs = xs.b.b;
    }
  }
  const defs = field(state, 7);
  defs.mark = defs.b.mark = defs.b.b.mark = 2;
  spine(field(defs, 0), 2);
  spine(field(defs, 1), 2);
  spine(field(defs, 2), 2, event => {
    if (event.a.n !== 0n) return;
    const method = event.b.a;
    method.mark = 2;
    const body = field(method, 3);
    if (body.a.n !== 1n) return;
    body.b.mark = body.b.b.mark = 1;
    spine(field(body.b, 1), 1);
  });
}
export function inspect(t: Counts, x: V) {
  if (x.mark === 1) t.code++;
  if (x.mark === 2) t.defs++;
}
export function nativeRead(t: Counts, op: number, x: V) {
  t.native++;
  if (op === 0) t.index++;
  if ([5, 6, 13, 14, 17, 18].includes(op)) t.defs++;
  else if (op === 0 && isPair(x) && isPair(x.a)) inspect(t, x.a.b);
  else if ([4, 15].includes(op) && isPair(x)) inspect(t, x.b);
}

// As in machine/Cache.antt, charge a remembered return the whole original
// cost. A depth cutoff can cause a miss but cannot grant a hit.
export type Bank = Map<Code, { arg: V; value: V; cost: Counts }[]>;
export function charge(t: Counts, delta: Counts) {
  for (const k of Object.keys(t) as (keyof Counts)[]) t[k] += delta[k];
}

const failed = Symbol("Core.run none");
export function run(root: Code, input: V, t = stats(), fuel = 100_000_000, cache?: Bank): V | undefined {
  const limit = t.ticks + fuel;
  function projection(e: V, right: boolean) {
    if (!isPair(e)) throw failed;
    t.env++;
    inspect(t, e);
    return right ? e.b : e.a;
  }
  function instant(c: Code, e: V): V | undefined {
    switch (c.op) {
      case Op.Lit: t.ops++; return c.lit;
      case Op.Id: t.ops++; return e;
      case Op.Left: t.ops++; return projection(e, false);
      case Op.Right: t.ops++; return projection(e, true);
      case Op.Lam: t.ops++; return clos(c.p, e);
      case Op.Access: {
        t.ops++; t.env++;
        for (let i = c.i; i > 0; i--) {
          if (!isPair(e)) throw failed;
          e = e.a;
        }
        if (!isPair(e)) throw failed;
        return e.b;
      }
      case Op.Closed:
        if (c.p.op === Op.Lam || c.p.op === Op.Lit) {
          t.ops += 2;
          return c.p.op === Op.Lam ? clos(c.p.p, zero) : c.p.lit;
        }
    }
  }
  // A non-instant operand goes back to a pending frame, which costs
  // one leave. Tail calls reuse the current continuation.
  function operand(c: Code, e: V): V {
    const w = instant(c, e);
    if (w) return w;
    const v = enter(c, e);
    if (++t.ticks > limit) throw failed;
    return v;
  }
  function enter(c: Code, e: V): V {
    while (++t.ticks <= limit) {
      const w = instant(c, e);
      if (w) return w;
      t.ops++;
      switch (c.op) {
        case Op.Seq: {
          e = operand(c.p, e);
          c = c.q;
          const v = instant(c, e);
          if (v) return v;
          break;
        }
        case Op.Fork: return pair(operand(c.p, e), operand(c.q, e));
        case Op.Applied: case Op.Call: {
          if (c.op === Op.Call && !isPair(e)) throw failed;
          const f = c.op === Op.Call ? e.a : operand(c.p, e);
          const x = c.op === Op.Call ? e.b : operand(c.q, e);
          if (f.k !== Kind.Clos) throw failed;
          e = pair(f.a, x);
          c = f.c;
          break;
        }
        case Op.Split: {
          if (!isPair(e) || e.a.k !== Kind.Num) throw failed;
          inspect(t, e);
          let n = e.a.n;
          while (n && c.q.op === Op.Split) { n--; c = c.q; t.ops++; }
          e = n ? pair(num(n - 1n), e.b) : e.b;
          c = n ? c.q : c.p;
          break;
        }
        case Op.Fix:
          if (!isPair(e)) throw failed;
          e = pair(clos(c, e.a), e);
          c = c.p;
          break;
        case Op.Prim:
          if (!isPair(e) || e.a.k !== Kind.Num || e.b.k !== Kind.Num ||
              (c.i === 5 && e.b.n > 4096n)) throw failed;
          return num(calc(c.i, e.a.n, e.b.n));
        case Op.Attempt: {
          nativeRead(t, c.i, e);
          const v = shortcut(c.i, e);
          if (v) return v;
          c = c.q;
          break;
        }
        case Op.Closed: {
          e = zero;
          c = c.p;
          const v = instant(c, e);
          if (v) return v;
          break;
        }
        case Op.Memo: {
          c = c.p;
          if (!cache) break;
          let rows = cache.get(c);
          if (!rows) cache.set(c, rows = []);
          for (const row of rows) if (equal(row.arg, e, 32)) {
            charge(t, row.cost);
            if (t.ticks > limit) throw failed;
            return row.value;
          }
          const cost = { ...t };
          const value = enter(c, e);
          for (const k of Object.keys(t) as (keyof Counts)[]) cost[k] = t[k] - cost[k];
          if (rows.length >= 128) rows.shift();
          rows.push({ arg: e, value, cost });
          return value;
        }
        default: throw Error("unknown instruction");
      }
    }
    throw failed;
  }
  try {
    const v = enter(root, input);
    t.ticks += 2;
    return t.ticks <= limit ? v : undefined;
  } catch (e) {
    if (e === failed) return;
    throw e;
  }
}
