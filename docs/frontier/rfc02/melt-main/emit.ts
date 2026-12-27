// Compile a method and emit either a proof term or a data certificate.
// In both modes the checker replays the real step on the same registers.
// The specialiser and the choice of evidence are outside the proof.
// This is an earlier form of ../melt-proof/emit.ts, which works on any step
// function. graphs.ts and certify.ts call it. The theorem and the Rattle
// checker are those of ../melt-proof.
import { type Code, type V, Kind, Op, zero, one, num, pair, clos, calc, loadCode, nil } from "../melt/values";
import { shortcut } from "../melt/native";
import { Graph, natives } from "../one-evaluator/graph";

class Unknown extends Error {}
class Leave extends Error {}
class Reg {
  open = true; mark = 0; c!: Code;
  constructor(readonly natural: boolean, readonly i: number) {}
  get k(): Kind { throw new Unknown("shape"); }
  get n(): bigint { throw new Unknown("number"); }
  get a(): V { throw new Unknown("shape"); }
  get b(): V { throw new Unknown("shape"); }
}
export const isReg = (v: V): v is Reg & V => v instanceof Reg;
export const parameter = (i: number, natural = true): V => new Reg(natural, i) as unknown as V;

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
  | { tag: "jump"; block: Block; ns: V[]; vs: V[]; answers: (V | undefined)[]; due: Due[] };
// Keep the shortcut with the proof request until emission. Failed traces
// and speculative prefixes of a branch never count as certificate uses.
type Due = { at: number; cast?: number; successor?: boolean; scan?: boolean }
  | { ticket: number } | { op: number; e: V; decline: boolean };
type Block = { index: number; state: V; nats: number; anys: number; body: Body };
// A run on ground trees that is worth proving once.
export type Ticket = { code: Code; env: V; value: V; answers: (V | undefined)[]; due: Due[] };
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

export function compile(root: Code, q: V, initial: V, limit = Infinity, symbolSlot = -1,
    finished: (state: V) => boolean = () => false, widenModulo = true) {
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
  let visits = 0, work = 0;
  function id(v: V): number {
    const old = ids.get(v);
    if (old !== undefined) return old;
    const key = v.k === Kind.Num ? "n" + v.n : v.k === Kind.Pair ? id(v.a) + "." + id(v.b) : "c" + v.c.id + "." + id(v.a);
    let x = pool.get(key);
    if (x === undefined) pool.set(key, x = pool.size);
    ids.set(v, x);
    return x;
  }

  // The block for a state, and what its registers get.
  function link(v: V) {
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
    const state = visit(v), key = tags.join(" ");
    let block = keys.get(key);
    if (!block) {
      if (blocks.length > 2048) throw Error("too many blocks");
      block = { index: blocks.length, state, nats: ns.length, anys: vs.length, body: undefined! };
      blocks.push(block);
      keys.set(key, block);
    }
    return { block, ns, vs };
  }

  // One path: the choices so far, then the first test that has none.
  function trace(block: Block, choices: boolean[]) {
    const lines: (Line | Test)[] = [];
    let answers: (V | undefined)[] = [], due: Due[] = [];
    let nats = block.nats, anys = block.anys, used = 0;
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
        due.push({ at });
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
        if (!v.natural && used || used > 32) throw new Leave("opaque test");
        if (used === choices.length) throw new Fork();
        const zero = choices[used++], p = natural();
        return [{ tag: "test", from: n, to: (p as any).i, zero }, zero ? [] : [p]];
      });
      answers.push(p);
      due.push({ at, cast: cast < 0 ? undefined : cast, successor: !!p });
      return p;
    }
    function math(op: number, a: V, b: V): V {
      if (!a.open && !b.open) {
        if (a.k !== Kind.Num || b.k !== Kind.Num) throw new Leave("not a number");
        const z = num(calc(op, a.n, b.n));
        if (op === 4 && widenModulo) soft.add(z);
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
        return [{ tag: "arith", to: (z as any).i, op, a: x, b: y }, [z]];
      });
      answers.push(z);
      due.push({ at });
      return z;
    }
    function trim(x: V, k: number): V {
      if (!k) return zero;
      if (isReg(x) || x.k !== Kind.Pair) throw new Leave("opaque operands");
      return pair(trim(x.a, k - 1), x.b);
    }
    function attempt(op: number, e: V): V | undefined {
      let v: V | undefined;
      try { v = shortcut(op, e); }
      catch (err) {
        if (!(err instanceof Unknown)) throw err;
        const n = op === 20 ? 3 : op === 1 || op === 3 ? 2 : 0;
        if (!n) throw new Leave("shortcut " + op);
        const arg = trim(e, n);
        const { at, v: [z] } = line("scan " + op + " " + key(arg), () => {
          const z = any();
          return [{ tag: "scan", to: (z as any).i, op, e: arg }, [z]];
        });
        answers.push(z);
        due.push({ at, scan: true });
        return z;
      }
      if (e.open) {
        answers.push(v);
        due.push({ op, e, decline: !v });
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
        due.push({ ticket: ticketed.get(old)! });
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
      tickets.push({ code: c, env: e, value: own, answers: mine, due: owed });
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
    let out: V | undefined, end: unknown;
    const from = visits;
    try { out = go(root, pair(q, block.state)); } catch (err) { end = err; }
    return { lines, answers, due, out, end, cost: visits - from };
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
      let end: Body, to: ReturnType<typeof link> | undefined;
      try { if (t.out) to = link(t.out); } catch (err) { t.end = err; if (!(err instanceof Leave)) throw err; }
      if (t.end instanceof Leave) end = { tag: "leave", why: t.end.message };
      else if (t.end) {
        // Look at both sides. The register is the same on both.
        const next = trace(block, [...choices, false]).lines.filter(l => l.tag === "test")[choices.length] as Test;
        end = { tag: "down", from: next.from.i, to: next.to,
          yes: build(block, [...choices, true])(0), no: build(block, [...choices, false])(0) };
      } else {
        const { block: target, ns, vs } = to!;
        const n = t.lines.length;
        work += t.cost;
        end = { tag: "jump", block: target, ns, vs, answers: t.answers, due: t.due.map(d =>
          "at" in d ? { ...d, at: n - 1 - d.at, cast: d.cast === undefined ? undefined : n - 1 - d.cast } : d) };
      }
      return t.lines.slice(start).reduceRight<Body>((rest, line) => line.tag === "test" ? rest : { tag: "line", line, rest }, end);
    };
  }

  link(initial);
  for (const b of blocks)
    b.body = finished(b.state) ? { tag: "leave", why: "finished" } :
      b.index < limit ? build(b, [])(0) : { tag: "leave", why: "block limit" };
  return { blocks, tickets, visits: () => visits, work: () => work };
}

const ops = ["addN", "subN", "mulN", "divN", "modN", "powN", "maxN", "minN", "xorN", "andN", "orN", "logN", "cmpN"];


// The names that the shared normal form gives to its nodes. Each instruction
// in a line is one call of intern, the outermost last.
const names = new Map<number, string>();
function codeText(c: Code): string {
  const known = names.get(c.id);
  if (known) return "Step." + known;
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

export function print(blocks: Block[], tickets: Ticket[], constants?: V) {
  const out: string[] = [], pool = new Map<string, string>(), byNode = new Map<V, string>();
  function ground(v: V): string {
    const old = byNode.get(v);
    if (old) return old;
    const text = v.k === Kind.Num ? "C.num " + v.n : v.k === Kind.Pair ? "C.pair " + ground(v.a) + " " + ground(v.b) :
      `C.clos (${codeText(v.c)}) ${ground(v.a)}`;
    let name = pool.get(text);
    if (!name) {
      pool.set(text, name = "d·" + pool.size);
      out.push(`abbrev ${name} : V\n${name} = ${text}\n`);
    }
    byNode.set(v, name);
    return name;
  }
  const trees = new Map<V, string>(), shared = new Map<string, string>();
  function tree(v: V): string {
    if (!v.open) return `(known ${ground(v)})`;
    if (isReg(v)) return v.natural ? `(nat ${v.i})` : `(any ${v.i})`;
    const old = trees.get(v);
    if (old) return old;
    const text = v.k === Kind.Clos ? `T.clos (${codeText(v.c)}) ${tree(v.a)}` : `T.pair ${tree(v.a)} ${tree(v.b)}`;
    const common = shared.get(text);
    if (common) { trees.set(v, common); return common; }
    const name = "t·" + shared.size;
    shared.set(text, name);
    trees.set(v, name);
    out.push(`abbrev ${name} : Tree\n${name} = ${text}\n`);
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
    if ("ticket" in d) return `ticket·${d.ticket} s`;
    if ("at" in d) {
      const fact = (i: number) => "h" + ".1".repeat(i) + ".0", x = fact(d.at);
      if (d.cast === undefined) return x;
      return d.successor ? `(${x}.0, ${x}.1, ${fact(d.cast)} ∙ ${x}.2)` : `${fact(d.cast)} ∙ ${x}`;
    }
    const op = natives[d.op], key = op + (d.decline ? "-" : "+");
    uses[key] = (uses[key] ?? 0) + 1;
    if (!natural) return "refl";
    if (!lemmas[op]) throw Error("No symbolic shortcut for " + op);
    return `N.${lemmas[op]}.${d.decline ? "2" : "1"} ${tree(d.e)}${d.decline ? "" : " _"} refl s`;
  }
  const owed = (ds: Due[]) => ds.reduce<string>((rest, d) => `(${evidence(d)}, ${rest})`, "tt");
  const list = (xs: string[]) => xs.map(x => x + " ∷ ").join("") + "[]";
  function body(b: Body): string {
    switch (b.tag) {
      case "leave": return "leave";
      case "jump": return `jump 1 ${b.block.index} (${list(b.ns.map(word))}) (${list(b.vs.map(tree))})`;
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
  function proof(b: Body): string {
    switch (b.tag) {
      case "leave": return "tt";
      case "jump": {
        const ns = `(${list(b.ns.map(word))})`, vs = `(${list(b.vs.map(tree))})`;
        // The last question is the first owed.
        const due = owed(b.due);
        return `(block·${b.block.index}, refl, (refill ${ns} ${vs} block·${b.block.index}.state,
    record { fuel = 100000; answers = ${list(b.answers.map(a => a ? `some ${tree(a)}` : "none"))};
      runs = (refl, λ s h. ${due}) }, refl), λ s h. tt)`;
      }
      case "down": return `(${proof(b.yes)}, refl,\n  ${proof(b.no)})`;
      case "line": return b.line.tag === "unpair" ? `(refl, refl, ${proof(b.rest)})` : `(refl, ${proof(b.rest)})`;
    }
  }
  const text: string[] = [];
  for (const b of blocks) {
    const state = tree(b.state), code = body(b.body);
    text.push(`abbrev pub block·${b.index} : Block\nblock·${b.index} = record { state = ${state}; facts = [];\n  body = ${code} }\n`);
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
  // The whole-move client checks its certificates in Rattle. Export the
  // very same blocks and quiet input to AnTT to prove the entry laws.
  if (constants) {
    const input = ground(constants);
    return header.split("use speed.Step")[0] + out.join("\n") + "\n" + text.join("\n") + "\n" +
      program + "\nabbrev pub quiet : V\nquiet = " + input + "\n";
  }
  const quiet = `
abbrev pub quiet : V
quiet = C.pair (C.num 0) (C.pair (C.num 0) (C.num 0))

`;
  if (process.env.VERDICT === "1") {
    // Weigh the certificate as the extra UTF-8 declarations, including
    // all tree nodes that the program did not already need.
    const bytes = () => Buffer.byteLength(out.join("\n") + "\n" + text.join("\n"));
    text.push(program);
    const graph = bytes(), before = out.length;
    let answers = 0, reasons = 0;
    function hint(d: Due, bank: number) {
      if ("op" in d) return "decide";
      if ("ticket" in d) {
        if (d.ticket >= bank) throw Error("forward ticket");
        return `cite (saved ${bank - 1 - d.ticket})`;
      }
      if (d.scan) return `scanned ${d.at}`;
      return d.cast === undefined ? `cite (premise ${d.at})` : `cite (via ${d.cast} ${d.at})`;
    }
    function trace(t: Pick<Ticket, "answers" | "due">, bank: number) {
      answers += t.answers.length;
      reasons += t.due.length;
      const xs = list(t.answers.map(a => a ? "some " + tree(a) : "none"));
      const ws = list(t.due.toReversed().map(d => hint(d, bank)));
      return `record { fuel = 100000; answers = ${xs}; reasons = ${ws} }`;
    }
    function plan(b: Body): string {
      switch (b.tag) {
        case "line": return plan(b.rest);
        case "leave": return "stop";
        case "jump": return `edge (${trace(b, tickets.length)} ∷ []) []`;
        case "down": return `both (${plan(b.yes)}) (${plan(b.no)})`;
      }
    }
    const bank = tickets.map((t, i) => `record { code = ${codeText(t.code)}; env = ${tree(t.env)}; value = ${tree(t.value)}; trace = ${trace(t, i)} }`);
    for (const b of blocks)
      text.push(`abbrev plan·${b.index} : Plan\nplan·${b.index} = ${plan(b.body)}\n`);
    text.push(`abbrev pub witness : Certificate\nwitness = (${list(bank)}, ${list(blocks.map(b => "plan·" + b.index))})\n`);
    console.error(JSON.stringify({ graph, certificate: bytes() - graph, answers, reasons,
      extraTrees: Buffer.byteLength(out.slice(before).map(x => x + "\n").join("")) }));
    return header + `from Prim.Native.Nat use ℕ
from std.Bool use cond
from melted.Checker use Certificate, Plan, both, edge, stop, cite, scanned, decide, verdict
from melted.Rules use premise, via, saved
` + quiet + out.join("\n") + "\n" + text.join("\n") + `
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
  function nameAnswers(b: Body) {
    if (b.tag === "line") nameAnswers(b.rest);
    if (b.tag === "down") { nameAnswers(b.yes); nameAnswers(b.no); }
    if (b.tag === "jump") for (const a of b.answers) if (a) tree(a);
  }
  if (natural) for (const b of blocks) nameAnswers(b.body);
  for (const b of blocks)
    text.push(`pub good·${b.index} : GoodBlock step quiet program block·${b.index}\ngood·${b.index} = ${proof(b.body)}\n`);
  text.push(`pub checked : Checked step quiet program\nchecked = ${blocks.reduceRight((r, b) => `(good·${b.index}, ${r})`, "tt")}\n`);
  if (process.env.COUNT_SHORTCUTS) console.error(JSON.stringify(uses));
  return header + `from std.Path use ◌≡◌, ◌∙◌, refl
from melted.Tree use Regs, build
from melted.Check use Checked, GoodBlock, refill
from melted.Facts use Gives
from melted.Theorem use arrived${natural ? "\nuse melted.Natural as N" : ""}
` + quiet + out.join("\n") + "\n" + text.join("\n");
}
