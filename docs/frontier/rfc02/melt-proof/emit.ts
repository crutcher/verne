// Compile a method and emit either a proof term or a data certificate.
// In both modes the checker replays the real step on the same registers.
// The specialiser and the choice of evidence are outside the proof.
//   STARTS=.../starts TERM_DIR=.../term bun emit.ts METHOD > src/Name.antt
// The file needs the step and the starting state as constants: see real.ts.
import { type Code, type V, Kind, Op, zero, one, num, pair, clos, calc, equal, field, loadCode, nil } from "../melt/values";
import { shortcut } from "../melt/native";
import { entries, stack } from "../melt/check";
import { fill } from "../melt/baseline";
import { term } from "../melt/prepare";
import { Graph, natives } from "../one-evaluator/graph";
import { readFileSync } from "node:fs";

class Unknown extends Error {}
class Leave extends Error {}
// An arm that no numbers reach. The body must have it all the same.
class Never extends Leave {}
class Reg {
  open = true; mark = 0; c!: Code;
  constructor(readonly natural: boolean, readonly i: number) {}
  get k(): Kind { throw new Unknown("shape"); }
  get n(): bigint { throw new Unknown("number"); }
  get a(): V { throw new Unknown("shape"); }
  get b(): V { throw new Unknown("shape"); }
}
export const isReg = (v: V): v is Reg & V => v instanceof Reg;

// Numbers that a loop may change, although this run knows them.
const soft = new WeakSet<V>(), softly = new Map<V, boolean>();
function isSoft(v: V): boolean {
  if (v.open) return true;
  if (v.k === Kind.Num) return soft.has(v);
  let x = softly.get(v);
  if (x === undefined) softly.set(v, x = v.k === Kind.Pair ? isSoft(v.a) || isSoft(v.b) : isSoft(v.a));
  return x;
}

type Word = V;
type Line = { tag: "arith"; to: number; op: number; a: Word; b: Word } | { tag: "scan"; to: number; op: number; e: V }
  | { tag: "unpair"; from: number; l: number; r: number } | { tag: "unnum"; from: number; to: number };
export type Body = { tag: "leave"; why: string } | { tag: "line"; line: Line; rest: Body }
  | { tag: "down"; from: number; to: number; no: Body; yes: Body }
  | { tag: "jump"; block: Block; ns: V[]; vs: V[]; moves: Move[]; entry: Due[] };
// A row means that looking up k in this heap returns present(value).
// A successor records the addN instruction that proves two slots differ.
type Fact = { tag: "row"; heap: V; k: V; value: V } | { tag: "next"; x: V; y: V };
type Show = (v: V) => string;
type Proof = string | ((show: Show) => string);
// Keep the shortcut with the proof request until emission. Failed traces
// and speculative prefixes of a branch never count as certificate uses.
type Due = Proof | { op: number; e: V; decline: boolean };
type Evidence = { fact: Fact; proof: Proof };
const render = (proof: Proof, show: Show) => typeof proof === "string" ? proof : proof(show);
const factRef = (i: number) => "#" + i;

// The last number of a child reference with a known root. Other keys
// retain the ordinary scan. The certificate must also prove validity.
function child(k: V) {
  if (isReg(k) || k.k !== Kind.Pair || isReg(k.b) || k.b.k !== Kind.Pair) return;
  const parent = k.b.a, slot = k.b.b;
  if (parent.open || parent.k !== Kind.Pair || parent.b.k !== Kind.Num) return;
  if (isReg(slot) && slot.natural) return slot;
}
// The same request as data, for the ordinary checker. Facts count from the
// newest. Rows of the heap have no data form yet.
export type Hint = { at: number; cast?: number; scan?: boolean } | { ticket: number } | "decide" | undefined;
export type Run = { answers: (V | undefined)[]; due: Due[]; hints: Hint[] };
// One move, the view before it, and the state after it.
type Move = Run & { calm: Run; to: V };
// The place is the state's pattern. The key adds the facts.
export type Block = { index: number; place: string; key: string; facts: Fact[]; state: V; nats: number; anys: number; body: Body };
// A run on ground trees that is worth proving once.
export type Ticket = { code: Code; env: V; value: V; answers: (V | undefined)[]; due: Due[]; hints: Hint[] };
type Test = { tag: "test"; from: Reg & V; to: number; zero: boolean };

// To exercise text comparison on open data, carry the first list tag
// of a nonempty Symbol in a register. Copy the path so shared constants
// elsewhere remain fixed. The jump still passes the original literal.
function liftSymbol(x: V, path: string): V {
  if (isReg(x) || x.k !== Kind.Pair) return x;
  if (!path) {
    // some (sym (cons c cs)). See terms/Family.antt, encodeVal.
    if (x.open || x.a.n !== 1n || x.b.k !== Kind.Pair || x.b.a.n !== 16n ||
        x.b.b.k !== Kind.Pair || x.b.b.a.k !== Kind.Pair || x.b.b.a.a.n !== 1n) return x;
    const tag = num(1);
    soft.add(tag);
    return pair(x.a, pair(x.b.a, pair(pair(tag, x.b.b.a.b), x.b.b.b)));
  }
  const left = path[0] === "a";
  const child = left ? x.a : x.b, y = liftSymbol(child, path.slice(1));
  return child === y ? x : left ? pair(y, x.b) : pair(x.a, y);
}

// Without heads every move ends its block. With them a path runs on until it
// meets one: the places of the states that shall have blocks.
export function compile(root: Code, see: Code, q: V, initial: V, heads?: Set<string>, limit = Infinity, symbolSlot = -1, rows = true) {
  if (limit !== Infinity && !(Number.isSafeInteger(limit) && limit > 0)) throw Error("Invalid block limit");
  if (!Number.isSafeInteger(symbolSlot) || symbolSlot < -1 || symbolSlot > 1024) throw Error("Invalid slot");
  // As in melt/baseline.ts, reach the top frame, then its slots and list cell.
  const path = symbolSlot < 0 ? "" : "bbbbbbabababa" + "bba" + "bb".repeat(symbolSlot) + "ba";
  const blocks: Block[] = [], keys = new Map<string, Block>();
  const ids = new Map<V, number>(), pool = new Map<string, number>();
  const shapes = new Map<V, string>(), shapeIds = new Map<string, number>();
  const bank = new Map<string, V>(), tickets: Ticket[] = [], ticketed = new Map<V, number>();
  // All instructions that this program runs, and those that a check runs. A
  // ticket's own run counts in the path that made it.
  let visits = 0, work = 0, shown: V | undefined;
  function id(v: V): number {
    const old = ids.get(v);
    if (old !== undefined) return old;
    const key = v.k === Kind.Num ? "n" + v.n : v.k === Kind.Pair ? id(v.a) + "." + id(v.b) : "c" + v.c.id + "." + id(v.a);
    let x = pool.get(key);
    if (x === undefined) pool.set(key, x = pool.size);
    ids.set(v, x);
    return x;
  }

  // The pattern of a state with the facts to retain, and what its registers get.
  function shape(v: V, evidence: Evidence[]) {
    if (blocks.length && path) v = liftSymbol(v, path);
    const ns: V[] = [], vs: V[] = [], seen = new Map<V, V>(), tags: string[] = [];
    function visit(x: V): V {
      if (!isSoft(x)) { tags.push("k" + id(x)); return x; }
      if (isReg(x) || !x.open && x.k === Kind.Num) {
        let r = isReg(x) ? seen.get(x) : undefined;
        if (!r) {
          const natural = !isReg(x) || x.natural, to = natural ? ns : vs;
          r = new Reg(natural, to.push(x) - 1) as unknown as V;
          if (isReg(x)) seen.set(x, r);
        }
        tags.push(((r as any).natural ? "n" : "v") + (r as any).i);
        return r;
      }
      if (x.k !== Kind.Pair) throw new Leave("closure in the state");
      const old = seen.get(x);
      if (old) { tags.push("@" + ids.get(old)); return old; }
      tags.push("(");
      const p = pair(visit(x.a), visit(x.b));
      ids.set(p, -seen.size);
      seen.set(x, p);
      return p;
    }
    const state = visit(v), place = tags.join(" "), facts: Fact[] = [], entry: Due[] = [];
    // Rename the retained rows with the state. Their payloads may keep
    // extra registers alive. Include every fact in the block identity.
    const slots = new Set<V>();
    for (const { fact, proof } of evidence) {
      if (fact.tag !== "row" || !seen.has(fact.heap)) continue;
      slots.add(fact.k.b.b);
      tags.push("row");
      facts.push({ tag: "row", heap: visit(fact.heap), k: visit(fact.k), value: visit(fact.value) });
      entry.push(proof);
    }
    for (const { fact, proof } of evidence) {
      if (fact.tag !== "next" || !(slots.has(fact.x) || slots.has(fact.y))) continue;
      if (!seen.has(fact.x) || !seen.has(fact.y)) continue;
      tags.push("next");
      facts.push({ tag: "next", x: visit(fact.x), y: visit(fact.y) });
      entry.push(proof);
    }
    return { state, place, key: tags.join(" "), facts, entry, ns, vs };
  }
  function link(v: V, evidence: Evidence[] = []) {
    const { state, place, key, facts, entry, ns, vs } = shape(v, evidence);
    let block = keys.get(key);
    if (!block) {
      if (blocks.length > 2048) throw Error("too many blocks");
      block = { index: blocks.length, place, key, facts, state, nats: ns.length, anys: vs.length, body: undefined! };
      blocks.push(block);
      keys.set(key, block);
    }
    return { block, ns, vs, entry };
  }

  // One path: the choices so far, then the first test that has none.
  function trace(block: Block, choices: boolean[]) {
    const lines: (Line | Test)[] = [];
    const evidence: Evidence[] = block.facts.map((fact, i) => ({ fact, proof: factRef(-1 - i) }));
    let answers: (V | undefined)[] = [], due: { at: number; how: Due; hint?: Hint }[] = [];
    let nats = block.nats, anys = block.anys, used = 0, before = 0;
    const natural = () => new Reg(true, nats++) as unknown as V, any = () => new Reg(false, anys++) as unknown as V;
    const known = new Map<string, { at: number; v: V[] }>();
    const name = (v: V) => isReg(v) ? (v.natural ? "n" : "v") + v.i : "k" + v.n;
    // A line of the program is a fact. Use an old one if it's there.
    function line(key: string, make: () => [Line | Test, V[]]) {
      let old = known.get(key);
      if (!old) {
        const [l, v] = make();
        known.set(key, old = { at: lines.push(l) - 1, v });
      }
      return old;
    }
    function halve(v: V): [V, V] {
      if (isReg(v)) {
        if (v.natural) throw new Leave("a number, not a pair");
        const { at, v: [l, r] } = line("pair " + v.i, () => {
          const l = any(), r = any();
          return [{ tag: "unpair", from: v.i, l: (l as any).i, r: (r as any).i }, [l, r]];
        });
        answers.push(pair(l, r));
        due.push({ at, how: "@", hint: { at } });
        return [l, r];
      }
      if (v.k !== Kind.Pair) throw new Leave("not a pair");
      return [v.a, v.b];
    }
    function asNumber(v: Reg & V) {
      return line("num " + v.i, () => {
        const r = natural();
        return [{ tag: "unnum", from: v.i, to: (r as any).i }, [r]];
      });
    }
    // A comparison is at most two, and that less one for each test before.
    const most = new Map<V, number>();
    // The predecessor, or undefined at zero.
    function peel(v: V): V | undefined {
      if (!isReg(v)) {
        if (v.k !== Kind.Num) throw new Leave("not a number");
        return v.n ? num(v.n - 1n) : undefined;
      }
      let n: Reg & V = v, cast = -1;
      if (!v.natural) { const x = asNumber(v); cast = x.at; n = x.v[0] as any; }
      const { at, v: [p] } = line("test " + n.i, () => {
        // Look into an unknown once a move, not down a whole list of them.
        if (!v.natural && used > before || used - before > 32) throw new Leave("opaque test");
        if (used === choices.length) throw new Fork();
        const zero = choices[used++], p = natural(), top = most.get(n);
        if (top !== undefined && !zero) most.set(p, top - 1);
        return [{ tag: "test", from: n, to: (p as any).i, zero }, zero ? [] : [p]];
      });
      if (p && most.get(p) === -1) throw new Never("no such order");
      answers.push(p);
      due.push({ at, how: cast < 0 ? "@" : p ? "(@.0, @.1, #" + cast + " ∙ @.2)" : "#" + cast + " ∙ @",
        hint: { at, cast: cast < 0 ? undefined : cast } });
      return p;
    }
    function math(op: number, a: V, b: V): V {
      if (!a.open && !b.open) {
        if (a.k !== Kind.Num || b.k !== Kind.Num) throw new Leave("not a number");
        const z = num(calc(op, a.n, b.n));
        if (op === 4) soft.add(z);
        return z;
      }
      function word(v: V): V {
        if (!isReg(v)) { if (v.k !== Kind.Num) throw new Leave("not a number"); return v; }
        if (!v.natural) throw new Leave("arithmetic on an unknown");
        return v;
      }
      const x = word(a), y = word(b);
      const { at, v: [z] } = line("math " + op + " " + name(x) + " " + name(y), () => {
        const z = natural();
        if (op === 12) most.set(z, 2);
        if (rows && op === 0 && isReg(x) && !y.open && y.n === 1n)
          evidence.push({ fact: { tag: "next", x, y: z }, proof: factRef(lines.length) });
        return [{ tag: "arith", to: (z as any).i, op, a: x, b: y }, [z]];
      });
      answers.push(z);
      due.push({ at, how: "@", hint: { at } });
      return z;
    }
    function trim(x: V, k: number): V {
      if (!k) return zero;
      if (isReg(x) || x.k !== Kind.Pair) throw new Leave("opaque operands");
      return pair(trim(x.a, k - 1), x.b);
    }
    // Keep the new row and at most one older row whose key is provably
    // distinct. This bounds the history at a loop, even for a fresh heap.
    function written(arg: V, heap: V, line: number) {
      const k = arg.a.a.b, value = arg.a.b, m = arg.b, slot = child(k);
      if (!slot || evidence.some(e => e.fact.tag === "row" && e.fact.heap === heap)) return;
      const parts = (v: V, i: Reg, show: Show) => `${show(v.a)} ${show(v.b.a)} (s.n ${i.i})`;
      const self = (show: Show) => `(W.valid ${parts(k, slot, show)} refl)`;
      const args = (show: Show) => [k, value, m, heap].map(show).join(" ");
      evidence.push({ fact: { tag: "row", heap, k, value },
        proof: show => `(remembered (C.num 0) (C.num 0) ${args(show)} ${self(show)} ${factRef(line)})` });
      for (const { fact, proof } of evidence) {
        if (fact.tag !== "row" || fact.heap !== m) continue;
        const old = child(fact.k);
        if (!old) continue;
        const next = evidence.find(e => e.fact.tag === "next" &&
          (e.fact.x === old && e.fact.y === slot || e.fact.x === slot && e.fact.y === old));
        if (!next || next.fact.tag !== "next") continue;
        const order = next.fact.x === old ? "earlier" : "later";
        evidence.push({ fact: { ...fact, heap }, proof: show => {
          const apart = `(W.${order} ${parts(fact.k, old, show)} ${parts(k, slot, show)} ${render(next.proof, show)})`;
          return `(W.carry ${show(fact.k)} ${args(show)} (C.present ${show(fact.value)}) ${self(show)} ${apart} ${factRef(line)} ${render(proof, show)})`;
        } });
        break;
      }
    }
    function attempt(op: number, e: V): V | undefined {
      let v: V | undefined;
      try { v = shortcut(op, e); }
      catch (err) {
        if (!(err instanceof Unknown)) throw err;
        const n = op === 20 ? 3 : op === 1 || op === 3 ? 2 : 0;
        if (!n) throw new Leave("shortcut " + op);
        const arg = trim(e, n);
        if (op === 1) {
          for (const { fact, proof } of evidence) {
            if (fact.tag !== "row" || fact.heap !== arg.b || key(fact.k) !== key(arg.a.b)) continue;
            const answer = pair(one, fact.value);
            answers.push(answer);
            due.push({ at: -1, how: proof });
            return answer;
          }
        }
        const { at, v: [z] } = line("scan " + op + " " + key(arg), () => {
          const z = any();
          return [{ tag: "scan", to: (z as any).i, op, e: arg }, [z]];
        });
        if (rows && op === 20) written(arg, z, at);
        answers.push(z);
        due.push({ at, how: "@", hint: { at, scan: true } });
        return z;
      }
      if (e.open) {
        answers.push(v);
        due.push({ at: -1, how: { op, e, decline: !v }, hint: "decide" });
      }
      return v;
    }
    // Registers and all, nodes are shared by content.
    function key(v: V): string {
      if (!v.open) return "k" + id(v);
      if (isReg(v)) return name(v);
      let k = shapes.get(v);
      if (!k) {
        const s = key(v.a) + " " + key(v.b) + (v.k === Kind.Clos ? " " + v.c.id : "");
        shapes.set(v, k = "s" + (shapeIds.get(s) ?? (shapeIds.set(s, shapeIds.size), shapeIds.size - 1)));
      }
      return k;
    }
    function remember(c: Code, e: V): V {
      const at = c.id + " " + id(e), old = bank.get(at);
      if (old) {
        answers.push(old);
        due.push({ at: -1, how: "ticket·" + ticketed.get(old) + " s", hint: { ticket: ticketed.get(old)! } });
        return old;
      }
      const saved = [answers, due] as const, before = visits;
      answers = []; due = [];
      let value: V, mine: typeof answers, owed: typeof due;
      try { value = go(c, e); }
      finally { mine = answers; owed = due; [answers, due] = saved; }
      if (visits - before < 1000 || value.open) { answers.push(undefined, ...mine); due.push(...owed); return value; }
      // Name the value apart from equal ones: the key is the node.
      const own = { ...value };
      if (isSoft(value)) soft.add(own);
      bank.set(at, own);
      ticketed.set(own, tickets.length);
      tickets.push({ code: c, env: e, value: own, answers: mine, due: owed.map(d => d.how), hints: owed.map(d => d.hint) });
      return remember(c, e);
    }
    function go(c: Code, e: V): V {
      for (;;) {
        visits++;
        switch (c.op) {
          case Op.Lit: return c.lit;
          case Op.Id: return e;
          case Op.Left: return halve(e)[0];
          case Op.Right: return halve(e)[1];
          case Op.Access: for (let n = c.i; n; n--) e = halve(e)[0]; return halve(e)[1];
          case Op.Seq: e = go(c.p, e); c = c.q; break;
          case Op.Fork: { const a = go(c.p, e); return pair(a, go(c.q, e)); }
          case Op.Lam: return clos(c.p, e);
          case Op.Call: case Op.Applied: {
            let f: V, x: V;
            if (c.op === Op.Call) [f, x] = halve(e); else { f = go(c.p, e); x = go(c.q, e); }
            if (isReg(f) || f.k !== Kind.Clos) throw new Leave("not a closure");
            e = pair(f.a, x); c = f.c; break;
          }
          case Op.Split: {
            const [x, rest] = halve(e), p = peel(x);
            e = p ? pair(p, rest) : rest; c = p ? c.q : c.p; break;
          }
          case Op.Fix: { const [a, b] = halve(e); e = pair(clos(c, a), pair(a, b)); c = c.p; break; }
          case Op.Prim: return math(c.i, ...halve(e));
          case Op.Attempt: { const v = attempt(c.i, e); if (v) return v; c = c.q; break; }
          case Op.Closed: e = zero; c = c.p; break;
          case Op.Memo: {
            if (e.open) { answers.push(undefined); c = c.p; break; }
            return remember(c.p, e);
          }
        }
      }
    }
    const moves: (Omit<Move, "due" | "calm"> & { due: typeof due; calm: { answers: typeof answers; due: typeof due } })[] = [];
    let at = block.state, end: unknown, cost = 0;
    try {
      do {
        const from = visits;
        answers = []; due = []; before = used;
        const to = go(root, pair(q, at)), n = lines.length, mine = { answers, due };
        cost += visits - from;
        // What the state before the move shows. The move's own lines must do.
        answers = []; due = [];
        const w = go(see, at);
        if (w.open || lines.length > n) throw Error("a view needs more than the move");
        // A state that shows something else is one to stop in.
        if (id(shown ??= w) !== id(w)) throw new Leave("a pause");
        shape(to, evidence);
        moves.push({ ...mine, calm: { answers, due }, to });
        at = to;
      } while (heads && moves.length < 64 && !heads.has(shape(at, []).place));
    } catch (err) { end = err; }
    return { lines, moves, evidence, end, cost };
  }
  class Fork extends Error {}

  function build(block: Block, choices: boolean[]): (from: number) => Body {
    const t = trace(block, choices);
    if (t.end && !(t.end instanceof Fork) && !(t.end instanceof Leave)) throw t.end;
    // The lines after the last test that was already placed.
    let start = 0, seen = 0;
    t.lines.forEach((l, i) => { if (l.tag === "test" && ++seen === choices.length) start = i + 1; });
    if (!choices.length) start = 0;
    return () => {
      let end: Body;
      if (t.end instanceof Never || t.end instanceof Leave && !t.moves.length) end = { tag: "leave", why: t.end.message };
      else if (t.end && !(t.end instanceof Leave)) {
        // Look at both sides. The register is the same on both.
        const next = trace(block, [...choices, false]).lines.filter(l => l.tag === "test")[choices.length] as Test;
        end = { tag: "down", from: next.from.i, to: next.to,
          yes: build(block, [...choices, true])(0), no: build(block, [...choices, false])(0) };
      } else {
        const { block: target, ns, vs, entry } = link(t.moves.at(-1)!.to, t.evidence);
        const n = t.lines.length;
        work += t.cost;
        // Facts start with the newest line. Negative indices name the
        // block's entry facts in order, after all of the lines.
        const project = (i: number) => "h" + ".1".repeat(n - 1 - i) + ".0";
        const bind = (due: Due, here = -1): Due => typeof due === "object" ? due : show => render(due, show)
          .replaceAll("@", here < 0 ? "" : project(here)).replace(/#(-?\d+)/g, (_, i) => project(+i));
        const newest = (h: Hint): Hint => typeof h === "object" && "at" in h ?
          { at: n - 1 - h.at, scan: h.scan, cast: h.cast === undefined ? undefined : n - 1 - h.cast } : h;
        const owed = ({ answers, due }: { answers: Run["answers"]; due: { at: number; how: Due; hint?: Hint }[] }): Run =>
          ({ answers, due: due.map(d => bind(d.how, d.at)), hints: due.map(d => newest(d.hint)) });
        end = { tag: "jump", block: target, ns, vs, entry: entry.map(d => bind(d)), moves: t.moves.map(m => ({
          to: m.to, ...owed(m), calm: owed(m.calm) })) };
      }
      return t.lines.slice(start).reduceRight<Body>((rest, line) => line.tag === "test" ? rest : { tag: "line", line, rest }, end);
    };
  }

  link(initial);
  for (const b of blocks)
    b.body = b.index < limit ? build(b, [])(0) : { tag: "leave", why: "block limit" };
  return { blocks, tickets, shown: () => shown, visits: () => visits, work: () => work };
}

const ops = ["addN", "subN", "mulN", "divN", "modN", "powN", "maxN", "minN", "xorN", "andN", "orN", "logN", "cmpN"];


// The names that the shared normal form gives to its nodes. Each instruction
// in a line is one call of intern, the outermost last.
const names = new Map<number, string>();
// Heads: the entry, the targets of a method's own backward jumps, and states
// in which it is over or looks into what it knows nothing about. Should a
// circle without a head remain, what it goes back to.
const frame = (b: Block) => { try { const f = stack(b.state).b.a; return { code: f.a, pc: field(f, 1).n }; } catch { return undefined; } };
function chosen(blocks: Block[]) {
  const heads = new Set([blocks[0].place]);
  const opaque = (b: Body): boolean => b.tag === "line" ? b.line.tag !== "arith" || opaque(b.rest) : b.tag === "down" && (opaque(b.yes) || opaque(b.no));
  const targets = (b: Body): Block[] => b.tag === "line" ? targets(b.rest) : b.tag === "down" ? [...targets(b.yes), ...targets(b.no)] : b.tag === "jump" ? [b.block] : [];
  for (const b of blocks) for (const t of targets(b.body)) {
    const x = frame(b), y = frame(t);
    if (x && y && equal(x.code, y.code) && y.pc <= x.pc) heads.add(t.place);
  }
  for (const b of blocks) if (b.body.tag === "leave" || opaque(b.body)) heads.add(b.place);
  const done = new Set<Block>(), open = new Set<Block>();
  function visit(b: Block) {
    open.add(b);
    for (const t of targets(b.body)) if (!heads.has(t.place)) if (open.has(t)) heads.add(t.place); else if (!done.has(t)) visit(t);
    open.delete(b);
    done.add(b);
  }
  for (const b of blocks) if (heads.has(b.place)) visit(b);
  return heads;
}

function nameCode(path: string, module: string, first: number) {
  const calls: number[] = [];
  const g = new class extends Graph {
    intern(kind: string, row: string) { const x = super.intern(kind, row); calls.push(x.n); return x; }
  }();
  g.codeId(path);
  let at = 0;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const cut = line.indexOf(" = ");
    if (cut < 0) continue;
    for (const t of line.slice(cut + 3).split(/[\s()]+/))
      if (/^(Core\.)?(lit|ident|left|right|seq|fork|lam|call|split|fix|prim|attempt|access|applied|closed|memo)$/.test(t)) at++;
    names.set(first + calls[at - 1], module + "." + line.slice(0, cut));
  }
  if (at !== calls.length) throw Error("lost count of the code");
}
function codeText(c: Code): string {
  const known = names.get(c.id);
  if (known) return known;
  const p = () => "(" + codeText(c.p) + ")", q = () => "(" + codeText(c.q) + ")";
  switch (c.op) {
    case Op.Left: return "C.left";
    case Op.Right: return "C.right";
    case Op.Lit: return "C.lit " + c.i;
    case Op.Id: return "C.ident";
    case Op.Seq: return `C.seq ${p()} ${q()}`;
    case Op.Fork: return `C.fork ${p()} ${q()}`;
    case Op.Split: return `C.split ${p()} ${q()}`;
    case Op.Applied: return `C.applied ${p()} ${q()}`;
    case Op.Lam: return `C.lam ${p()}`;
    case Op.Fix: return `C.fix ${p()}`;
    case Op.Closed: return `C.closed ${p()}`;
    case Op.Memo: return `C.memo ${p()}`;
    case Op.Call: return "C.call";
    case Op.Access: return "C.access " + c.i;
    case Op.Prim: return "C.prim " + ops[c.i];
    case Op.Attempt: return `C.attempt C.${natives[c.i]} ${p()}`;
  }
}

type Definition = { name: string; type: "V" | "Tree"; text: string };

// A declaration per pair costs more than the pairs. Inline a small
// child used once. Keep shared subtrees, and keep all names referenced
// directly by blocks and proofs. Children precede their parents.
function definitions(nodes: Definition[], roots: string) {
  const ref = /\b[dt]·\d+\b/g;
  const keep = new Set(roots.match(ref) ?? []), seen = new Set<string>();
  for (const node of nodes) {
    for (const id of node.text.match(ref) ?? []) {
      if (seen.has(id)) keep.add(id);
      seen.add(id);
    }
  }
  const inline = new Map<string, string>(), out: string[] = [];
  for (const { name, type, text } of nodes) {
    const value = text.replace(ref, id => inline.get(id) ?? id);
    if (!keep.has(name) && value.length < 128) inline.set(name, `(${value})`);
    else out.push(`abbrev ${name} : ${type}\n${name} = ${value}\n`);
  }
  return out.join("\n");
}

// A certificate as data proves the moves and not that they are silent, so the
// tickets of the views stay out. The others in order, with their new numbers.
export function cited(blocks: Block[], tickets: Ticket[]) {
  const used = new Set<number>();
  function need(hints: Hint[]) {
    for (const h of hints) {
      if (!h) throw Error("a reason without a form as data");
      if (h === "decide" || !("ticket" in h) || used.has(h.ticket)) continue;
      used.add(h.ticket);
      need(tickets[h.ticket].hints);
    }
  }
  const walk = (b: Body): void => { if (b.tag === "line") walk(b.rest); else if (b.tag === "down") { walk(b.yes); walk(b.no); } else if (b.tag === "jump") b.moves.forEach(m => need(m.hints)); };
  for (const b of blocks) {
    if (b.facts.length) throw Error("a premise without a form as data");
    walk(b.body);
  }
  const order = [...used].sort((x, y) => x - y);
  return { bank: order.map(i => tickets[i]), number: new Map(order.map((t, i) => [t, i])) };
}

function print(blocks: Block[], tickets: Ticket[], shown: V) {
  const nodes: Definition[] = [], pool = new Map<string, string>(), byNode = new Map<V, string>();
  function ground(v: V): string {
    const old = byNode.get(v);
    if (old) return old;
    const text = v.k === Kind.Num ? "C.num " + v.n : v.k === Kind.Pair ? "C.pair " + ground(v.a) + " " + ground(v.b) :
      `C.clos (${codeText(v.c)}) ${ground(v.a)}`;
    let name = pool.get(text);
    if (!name) {
      pool.set(text, name = "d·" + pool.size);
      nodes.push({ name, type: "V", text });
    }
    byNode.set(v, name);
    return name;
  }
  // A jump renames registers. Equal subtrees can then recur in hundreds
  // of blocks as different objects. Give equal printed terms one name.
  const trees = new Map<V, string>(), shared = new Map<string, string>();
  function tree(v: V): string {
    if (!v.open) return `(known ${ground(v)})`;
    if (isReg(v)) return v.natural ? `(nat ${v.i})` : `(any ${v.i})`;
    const old = trees.get(v);
    if (old) return old;
    const text = v.k === Kind.Clos ? `T.clos (${codeText(v.c)}) ${tree(v.a)}` : `T.pair ${tree(v.a)} ${tree(v.b)}`;
    let name = shared.get(text);
    if (!name) {
      shared.set(text, name = "t·" + shared.size);
      nodes.push({ name, type: "Tree", text });
    }
    trees.set(v, name);
    return name;
  }
  const word = (v: V) => isReg(v) ? `reg ${v.i}` : `T.lit ${v.n}`;
  const natural = process.env.NATURAL === "1";
  const lemmas: Record<string, string> = {
    giveOp: "give", atKey: "key-of", putOp: "put", atIndex: "index",
    lengthOp: "length", appendOp: "append", sideOp: "side", textEq: "text",
  };
  const uses: Record<string, number> = {};
  function evidence(d: Due): string {
    if (typeof d !== "object") return render(d, show);
    const op = natives[d.op], key = op + (d.decline ? "-" : "+");
    uses[key] = (uses[key] ?? 0) + 1;
    if (!natural) return "refl";
    if (!lemmas[op]) throw Error("No symbolic shortcut for " + op);
    return `N.${lemmas[op]}.${d.decline ? "2" : "1"} ${tree(d.e)}${d.decline ? "" : " _"} refl s`;
  }
  // The last question is the first owed.
  const show = (v: V) => `(build s ${tree(v)})`;
  const owed = (ds: Due[]) => ds.reduce<string>((rest, d) => `(${evidence(d)}, ${rest})`, "tt");
  const list = (xs: string[]) => xs.map(x => x + " ∷ ").join("") + "[]";
  function fact(f: Fact) {
    if (f.tag === "next") return `calls addN ${tree(f.x)} (known (C.num 1)) ${tree(f.y)}`;
    const input = pair(pair(zero, f.k), f.heap);
    return `ran atKey ${tree(input)} ${tree(pair(one, f.value))}`;
  }
  function body(b: Body): string {
    switch (b.tag) {
      case "leave": return "leave";
      case "jump": return `jump ${b.moves.length} ${b.block.index} (${list(b.ns.map(word))}) (${list(b.vs.map(tree))})`;
      case "down": return `down ${b.from} ${b.to}\n  (${body(b.yes)})\n  (${body(b.no)})`;
      case "line": {
        const l = b.line, rest = `\n  (${body(b.rest)})`;
        switch (l.tag) {
          case "arith": return `arith ${l.to} ${ops[l.op]} (${word(l.a)}) (${word(l.b)})` + rest;
          case "scan": return `scan ${l.to} ${natives[l.op]} ${tree(l.e)}` + rest;
          case "unpair": return `unpair ${l.from} ${l.l} ${l.r}` + rest;
          case "unnum": return `unnum ${l.from} ${l.to}` + rest;
        }
      }
    }
  }
  const asked = (xs: (V | undefined)[]) => list(xs.map(a => a ? `some ${tree(a)}` : "none"));
  function hush(b: Body): string {
    switch (b.tag) {
      case "leave": return "tt";
      case "jump": return b.moves.reduceRight((rest, m) => `((100000, ${asked(m.calm.answers)}, (refl, λ s h. ${owed(m.calm.due)})), ${rest})`, "tt");
      case "down": return `(${hush(b.yes)},\n  ${hush(b.no)})`;
      case "line": return hush(b.rest);
    }
  }
  function proof(b: Body): string {
    switch (b.tag) {
      case "leave": return "tt";
      case "jump": {
        const ns = `(${list(b.ns.map(word))})`, vs = `(${list(b.vs.map(tree))})`;
        const entry = b.entry.reduceRight<string>((rest, d) => `(${evidence(d)}, ${rest})`, "tt");
        const chain = b.moves.reduceRight((rest, m, i) => `(${i + 1 < b.moves.length ? tree(m.to) : `refill ${ns} ${vs} block·${b.block.index}.state`},
    record { fuel = 100000; answers = ${asked(m.answers)};
      runs = (refl, λ s h. ${owed(m.due)}) }, ${rest})`, "refl");
        return `(block·${b.block.index}, refl, ${chain}, λ s h. ${entry})`;
      }
      case "down": return `(${proof(b.yes)}, refl,\n  ${proof(b.no)})`;
      case "line": return b.line.tag === "unpair" ? `(refl, refl, ${proof(b.rest)})` : `(refl, ${proof(b.rest)})`;
    }
  }
  const text: string[] = [];
  for (const b of blocks) {
    const state = tree(b.state), code = body(b.body);
    text.push(`abbrev pub block·${b.index} : Block\nblock·${b.index} = record { state = ${state}; facts = ${list(b.facts.map(fact))};\n  body = ${code} }\n`);
  }
  const program = `abbrev pub program : Program\nprogram = ${list(blocks.map(b => "block·" + b.index))}\n`;
  const header = `-- Written by emit.ts.
from std.List use [], ◌∷◌
from std.Option use none, some
use machine.Core as C
from machine.Core use V, atKey, textEq, putOp
from ops use ${ops.join(", ")}
from melted.Tree use Tree, known, nat, any, reg
use melted.Tree as T
from melted.Residual use Block, Program, leave, jump, down, arith, scan, unpair, unnum
use speed.Step
from speed.Step use step
`;
  const quiet = `
abbrev pub quiet : V
quiet = C.pair (C.num 0) (C.pair (C.num 0) (C.num 0))

`;
  if (process.env.VERDICT === "1") {
    // Weigh the certificate as the extra UTF-8 declarations, including
    // all tree nodes that the program did not already need.
    const bytes = () => { const roots = text.join("\n"); return Buffer.byteLength(definitions(nodes, roots) + "\n" + roots); };
    text.push(program);
    const graph = bytes(), { bank, number } = cited(blocks, tickets);
    let answers = 0, reasons = 0;
    function hint(h: Hint, saved: number) {
      if (!h || h === "decide") return "decide";
      if ("ticket" in h) return `cite (saved ${saved - 1 - number.get(h.ticket)!})`;
      if (h.scan) return `scanned ${h.at}`;
      return h.cast === undefined ? `cite (premise ${h.at})` : `cite (via ${h.cast} ${h.at})`;
    }
    function trace(t: Run, saved: number) {
      answers += t.answers.length;
      reasons += t.hints.length;
      return `record { fuel = 100000; answers = ${asked(t.answers)}; reasons = ${list(t.hints.toReversed().map(h => hint(h, saved)))} }`;
    }
    function plan(b: Body): string {
      switch (b.tag) {
        case "line": return plan(b.rest);
        case "leave": return "stop";
        case "jump": return `edge (${list(b.moves.map(m => trace(m, bank.length)))}) []`;
        case "down": return `both (${plan(b.yes)}) (${plan(b.no)})`;
      }
    }
    const saved = bank.map((t, i) => `record { code = ${codeText(t.code)}; env = ${tree(t.env)}; value = ${tree(t.value)}; trace = ${trace(t, i)} }`);
    for (const b of blocks)
      text.push(`abbrev plan·${b.index} : Plan\nplan·${b.index} = ${plan(b.body)}\n`);
    text.push(`abbrev pub witness : Certificate\nwitness = (${list(saved)}, ${list(blocks.map(b => "plan·" + b.index))})\n`);
    console.error(JSON.stringify({ graph, certificate: bytes() - graph, answers, reasons }));
    const roots = text.join("\n");
    return header + `from Prim.Native.Nat use ℕ
from std.Bool use cond
from melted.Checker use Certificate, Plan, both, edge, stop, cite, scanned, decide, verdict
from melted.Rules use premise, via, saved
` + quiet + definitions(nodes, roots) + "\n" + roots + `
abbrev pub answer : ℕ
answer = cond (verdict step quiet program witness) 1 0
`;
  }
  tickets.forEach((t, i) => {
    const e = tree(t.env), b = tree(t.value), due = owed(t.due);
    text.push(`ticket·${i} : (s : Regs) → Gives (${codeText(t.code)}) (build s ${e}) (build s ${b})
ticket·${i} s = arrived (${codeText(t.code)}) ${e} ${b} [] 100000 (${list(t.answers.map(a => a ? "some " + tree(a) : "none"))}) (refl, λ s h. ${due}) s tt\n`);
  });
  text.push(program);
  // Name answers before any extra trees for the lemmas. This keeps all
  // original names stable when comparing the two certificate forms.
  function nameAnswers(b: Body, calm: boolean) {
    if (b.tag === "line") nameAnswers(b.rest, calm);
    if (b.tag === "down") { nameAnswers(b.yes, calm); nameAnswers(b.no, calm); }
    if (b.tag === "jump") b.moves.toReversed().forEach((m, i) => {
      if (!calm && i) tree(m.to);
      const { answers, due } = calm ? m.calm : m;
      asked(answers);
      for (const d of due) if (typeof d !== "object") render(d, show);
    });
    if (b.tag === "jump" && !calm) for (const d of b.entry.toReversed()) evidence(d);
  }
  if (natural) for (const calm of [false, true]) for (const b of blocks) nameAnswers(b.body, calm);
  for (const b of blocks)
    text.push(`pub good·${b.index} : GoodBlock step quiet program block·${b.index}\ngood·${b.index} = ${proof(b.body)}\n`);
  text.push(`pub checked : Checked step quiet program\nchecked = ${blocks.reduceRight((r, b) => `(good·${b.index}, ${r})`, "tt")}\n`);
  text.push(`-- What every state on the way shows.
abbrev pub shown : V\nshown = ${ground(shown)}\n`);
  for (const b of blocks)
    text.push(`pub calm·${b.index} : Hushed step See.see quiet shown program block·${b.index}.state block·${b.index}.facts block·${b.index}.body good·${b.index}\nunfolding good·${b.index}\ncalm·${b.index} = ${hush(b.body)}\n`);
  text.push(`pub silent : Silent step See.see quiet shown program program checked\nunfolding checked\nsilent = ${blocks.reduceRight((r, b) => `(calm·${b.index}, ${r})`, "tt")}\n`);
  if (process.env.COUNT_SHORTCUTS) console.error(JSON.stringify(uses));
  const roots = text.join("\n");
  return header + `from std.Path use ◌≡◌, ◌∙◌, refl
from melted.Tree use Regs, build
from melted.Check use Checked, GoodBlock, refill
from melted.Facts use Gives, calls, ran
from melted.Store use remembered
use melted.Writes as W
from melted.Theorem use arrived${natural ? "\nuse melted.Natural as N" : ""}
from melted.Silent use Hushed, Silent
use speed.See
` + quiet + definitions(nodes, roots) + "\n" + roots;
}

// A method from its entry: arguments, heap, callers and the next free number
// are open. TOP=1 has it called by nobody. PATHS=1 makes a block at heads only.
export function program(name: string, rows = true) {
  const { root, size } = loadCode(term + "/step"), see = loadCode(term + "/see").root, q = pair(zero, nil);
  nameCode(term + "/step", "Step", 0);
  // Two files, one way to number their instructions.
  (function shift(c: Code | undefined, done: Set<Code>) {
    if (!c || done.has(c)) return;
    done.add(c); (c as { id: number }).id += size; shift(c.p, done); shift(c.q, done);
  })(see, new Set());
  nameCode(term + "/see", "See", size);
  const m = entries(process.env.STARTS!).find(m => m.name === name)!;
  let n = 0, v = 0;
  const args = Array.from({ length: m.argc }, () => new Reg(true, n++) as unknown as V);
  const any = () => new Reg(false, v++) as unknown as V;
  const start = fill(m.state, args, any(), process.env.TOP ? nil : any(), new Reg(true, n++) as unknown as V);
  const limit = Number(process.env.BLOCK_LIMIT ?? Infinity), slot = Number(process.env.SYMBOL_SLOT ?? -1);
  const short = compile(root, see, q, start, undefined, limit, slot, rows), made = process.env.PATHS ? compile(root, see, q, start, chosen(short.blocks), limit, slot, rows) : short;
  return { name: m.name, root, q, made };
}

if (import.meta.main) {
  const { name, made: { blocks, tickets, shown, visits, work } } = program(process.argv[2], process.env.VERDICT !== "1");
  const count = (b: Body): Record<string, number> => {
    const t: Record<string, number> = {};
    (function walk(b: Body) {
      const k = b.tag === "line" ? b.line.tag : b.tag === "leave" ? "leave: " + b.why : b.tag;
      t[k] = (t[k] ?? 0) + 1;
      if (b.tag === "line") walk(b.rest);
      if (b.tag === "down") { walk(b.yes); walk(b.no); }
    })(b);
    return t;
  };
  for (const b of blocks) console.error(b.index, b.nats, b.anys, JSON.stringify(count(b.body)));
  console.error(name, "blocks", blocks.length, "tickets", tickets.length, "visits", visits(), "checked", work());
  console.log(print(blocks, tickets, shown()!));
}
