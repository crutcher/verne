// The 24 shortcuts of machine/Core.antt, in constructor order. Undefined
// declines to the ordinary code. The encoded empty option is a success.
// Inspect k or n before taking a field. A symbolic argument can then
// report that its shape or number is still needed.
import { type V, Kind, Op, code, zero, one, nil, num, isPair, pair, clos, cons } from "./values";
const truth = (p: boolean) => p ? one : zero;
const some = (v: V) => pair(one, v);
const cell = (v: V) => isPair(v) && isPair(v.b);
const word = (v: V) => v.k === Kind.Num && v.n < (1n << 64n);
const bind = code(Op.Applied, 0, code(Op.Right), code(Op.Left));
function index(xs: V, i: bigint) {
  while (cell(xs)) {
    if (!i--) return some(xs.b.a);
    xs = xs.b.b;
  }
  return nil;
}
function sameKey(x: V, y: V): boolean {
  if (!isPair(x) || !isPair(y)) return false;
  const a = x.b, b = y.b;
  if (a.k === Kind.Num && b.k === Kind.Num) return a.n === b.n;
  return isPair(a) && isPair(b) && a.b.k === Kind.Num && b.b.k === Kind.Num &&
    a.b.n === b.b.n && sameKey(a.a, b.a);
}
function rank(x: V, y: V, old = 1): number {
  if (!isPair(x) || !isPair(y)) return old;
  const a = x.b, b = y.b;
  if (a.k === Kind.Num) {
    if (isPair(b)) return 0;
    if (b.k === Kind.Num) return a.n < b.n ? 0 : a.n === b.n ? old : 2;
  } else if (isPair(a)) {
    if (b.k === Kind.Num) return 2;
    if (isPair(b) && a.b.k === Kind.Num && b.b.k === Kind.Num)
      return rank(a.a, b.a, a.b.n < b.b.n ? 0 : a.b.n === b.b.n ? old : 2);
  }
  return old;
}
function head(x: V | undefined, tag: number) {
  return x && cell(x) && x.a.n === BigInt(tag) ? x.b.a : undefined;
}
function first(x: V): V | undefined {
  if (!cell(x) || !isPair(x.b.b)) return;
  const arg = x.b.b.a;
  if (x.a.n === 0n) return head(head(arg, 25), 17);
  if (x.a.n === 3n) return first(arg);
}
function text(x: V, y: V) {
  while (cell(x) && cell(y)) {
    if (x.b.a.k !== Kind.Num || y.b.a.k !== Kind.Num || x.b.a.n !== y.b.a.n) return false;
    x = x.b.b;
    y = y.b.b;
  }
  return isPair(x) && isPair(y) && x.b.k === Kind.Num && y.b.k === Kind.Num;
}
const bare = (x: V) => cell(x) && isPair(x.b.b) && isPair(x.b.b.a) && x.b.b.a.a.n === 24n;
function test(x: V, y: V) {
  const a = head(x, 0), b = head(y, 0);
  if (a?.k !== Kind.Num || b?.k !== Kind.Num) return;
  if (a.n !== b.n) return zero;
  if (bare(x) && bare(y)) return one;
}
function mark(x: V) {
  const n = isPair(x) && x.a.k === Kind.Num ? x.a.n : 0n;
  return n < 4n ? n : n + 1n;
}
function ids(x: V, y: V) {
  const a = head(head(x, 4), 9), b = head(head(y, 4), 9);
  if (a && b) return truth(sameKey(a, b));
}
function compare(x: V, y: V): V | undefined {
  if (mark(x) !== mark(y)) return zero;
  if (!isPair(x) || x.a.n !== 0n) return ids(x, y);
  if (!isPair(y) || y.a.n !== 0n || !cell(x) || !cell(y) ||
      x.b.a.k !== Kind.Num || y.b.a.k !== Kind.Num || !isPair(x.b.b) || !isPair(y.b.b)) return;
  if (x.b.a.n !== y.b.a.n) return zero;
  let p = x.b.b.a, q = y.b.b.a;
  while (isPair(p) && isPair(q)) {
    if (p.b.k === Kind.Num && q.b.k === Kind.Num) return one;
    if (p.b.k === Kind.Num && isPair(q.b) || q.b.k === Kind.Num && isPair(p.b)) return zero;
    if (!cell(p) || !cell(q) || !isPair(p.b.b) || !isPair(q.b.b)) return;
    const a = head(p.b.a, 17), b = head(q.b.a, 17);
    if (!a || !b) return;
    if (mark(a) !== mark(b)) return zero;
    const v = ids(a, b) ?? test(a, b);
    if (v !== one) return v;
    p = p.b.b.a;
    q = q.b.b.a;
  }
}
function other(d: V, a: V, b: V) {
  const x = first(a), y = first(b);
  if (!x || !y) return;
  const g = head(y, 0);
  if (g?.k !== Kind.Num || !bare(y)) return zero;
  const f = head(x, 0);
  if (f?.k === Kind.Num) {
    if (f.n === g.n) return zero;
  } else {
    if (!head(x, 8)) return;
    if (g.n >= 1n && g.n <= 6n) return zero;
  }
  if (!isPair(d) || !word(g)) return;
  let decl = index(d.a, g.n);
  for (let i = 0; i < 9; i++) {
    if (!isPair(decl)) return zero;
    decl = decl.b;
  }
  return truth(isPair(decl) && isPair(decl.a) && decl.a.a.k === Kind.Num && decl.a.a.n !== 0n);
}
function plain(x: V, n: number): boolean {
  if (!n || !isPair(x) || x.a.k !== Kind.Num) return false;
  const t = x.a.n;
  const a = () => isPair(x.b) && plain(x.b.a, n - 1);
  const b = () => isPair(x.b) && isPair(x.b.b) && plain(x.b.b.a, n - 1);
  if (t === 0n) return b();
  if (t === 1n || t === 6n || t === 25n) return a() && b();
  if (t === 3n || t === 4n) return false;
  if (t === 5n || t === 7n || t === 8n || t === 17n || t === 26n) return a();
  return true;
}
function collapse(xs: V, n: number): V | undefined {
  if (n === 0) return;
  if (!cell(xs)) return pair(num(2), zero);
  if (!cell(xs.b.b)) return xs.b.a;
  const v = collapse(xs.b.b, n - 1);
  if (v) return pair(one, pair(xs.b.a, pair(v, zero)));
}
function list(items: V[], tail = nil) {
  for (let i = items.length; i--;) tail = cons(items[i], tail);
  return tail;
}

export function shortcut(op: number, e: V): V | undefined {
  if (!isPair(e)) return;
  let xs = e.b, i = 0;
  const out: V[] = [];
  switch (op) {
    case 2: return first(xs);
    case 6:
      while (cell(xs) && isPair(xs.b.a) && xs.b.a.a.k === Kind.Num) {
        if (xs.b.a.a.n === 1n) return;
        xs = xs.b.b;
      }
      return isPair(xs) && xs.b.k === Kind.Num ? nil : undefined;
    case 15:
      while (cell(xs)) { i++; xs = xs.b.b; }
      return num(i);
    case 16:
      while (cell(xs)) {
        if (isPair(xs.b.b)) { out.push(xs.b.a); xs = xs.b.b.a; }
        else if (xs.b.b.k === Kind.Num) xs = xs.b.a;
        else break;
      }
      return list(out);
    case 21: return plain(xs, 12) ? zero : undefined;
    case 22: return collapse(xs, 24);
    case 23: {
      const v = head(xs, 0);
      return v && clos(bind, v);
    }
  }
  if (!isPair(e.a)) return;
  let x = e.a.b;
  switch (op) {
    case 0: return word(xs) ? index(x, xs.n) : undefined;
    case 1:
      while (cell(xs) && isPair(xs.b.a)) {
        if (sameKey(x, xs.b.a.a)) return some(xs.b.a.b);
        xs = xs.b.b;
      }
      return nil;
    case 3: return truth(text(x, xs));
    case 4: {
      if (!word(x)) return;
      const original = xs;
      while (cell(xs)) {
        if (BigInt(out.length) === x.n) return list(out);
        out.push(xs.b.a);
        xs = xs.b.b;
      }
      return original;
    }
    case 7: return compare(x, xs);
    case 8: {
      const t = head(x, 17), u = head(xs, 17);
      return t && u && test(t, u);
    }
    case 9:
      while (cell(x)) { out.push(x.b.a); x = x.b.b; }
      return list(out, xs);
    case 10:
      while (cell(xs)) {
        const t = compare(x, xs.b.a);
        if (t !== zero) return t;
        xs = xs.b.b;
      }
      return zero;
    case 11: {
      const a = head(x, 0), b = head(xs, 0);
      return truth(a?.k === Kind.Num && b?.k === Kind.Num && a.n === b.n);
    }
    case 12:
      if (!isPair(x) || x.a.k !== Kind.Num || x.a.n === 1n) return;
      return x.a.n === 2n ? xs : cons(x, xs);
    case 17:
      if (x.k !== Kind.Num) return;
      while (cell(xs)) {
        const a = xs.b.a;
        if (cell(a) && a.a.n === 5n && a.b.a.n === x.n && isPair(a.b.b)) out.push(a.b.b.a);
        xs = xs.b.b;
      }
      return list(out);
    case 19: return num(rank(x, xs));
  }
  if (!isPair(e.a.a)) return;
  const y = e.a.a.b;
  switch (op) {
    case 5: case 18: {
      if (y.k !== Kind.Num) return;
      let result = nil;
      while (cell(xs)) {
        const a = xs.b.a;
        if (cell(a) && a.a.n === (op === 5 ? 4n : 6n) && a.b.a.n === y.n &&
            isPair(a.b.b) && text(x, a.b.b.a)) {
          if (op === 18) return one;
          if (isPair(a.b.b.b)) {
            const v = a.b.b.b.a;
            if (head(v, 3)?.n !== 1000001n) result = some(v);
          }
        }
        xs = xs.b.b;
      }
      return op === 5 ? result : zero;
    }
    case 13: return other(y, x, xs);
    case 14: {
      if (!isPair(e.a.a.a) || xs.k !== Kind.Num) return;
      const d = e.a.a.a.b;
      let n = xs.n;
      while (cell(x)) {
        const m = head(x.b.a, 0);
        if (m && isPair(m) && other(d, y, m.a) !== one) out.push(pair(num(n), m));
        x = x.b.b;
        n++;
      }
      return list(out);
    }
    case 20: {
      const row = pair(y, x);
      while (cell(xs) && isPair(xs.b.a)) {
        const r = rank(y, xs.b.a.a);
        if (r < 2) return list(out, cons(row, r === 0 ? xs : xs.b.b));
        out.push(xs.b.a);
        xs = xs.b.b;
      }
      return list(out, cons(row, nil));
    }
    default: throw Error("unknown shortcut");
  }
}
