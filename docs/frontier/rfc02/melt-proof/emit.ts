// Compile one method into the language of src/Residual.antt, with a
// certificate for AnTT. Nothing here is trusted: AnTT runs the real step on
// the same registers and compares.
//   STARTS=.../starts TERM_DIR=.../term bun emit.ts METHOD > src/Name.antt
// The file needs the step and the starting state as constants: see real.ts.
import { type Code, type V, Kind, Op, zero, one, num, pair, clos, calc, loadCode, nil } from "../melt/values";
import { shortcut } from "../melt/native";
import { entries } from "../melt/check";
import { fill } from "../melt/baseline";
import { term } from "../melt/prepare";
import { Graph, natives } from "../one-evaluator/graph";
import { readFileSync } from "node:fs";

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
const isReg = (v: V): v is Reg & V => v instanceof Reg;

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
type Body = { tag: "leave"; why: string } | { tag: "line"; line: Line; rest: Body }
  | { tag: "down"; from: number; to: number; no: Body; yes: Body }
  | { tag: "jump"; block: Block; ns: V[]; vs: V[]; answers: (V | undefined)[]; due: Due[] };
type Due = string;
type Block = { index: number; state: V; nats: number; anys: number; body: Body };
// A run on ground trees that is worth proving once.
type Ticket = { code: Code; env: V; value: V; answers: (V | undefined)[]; due: string[] };
type Test = { tag: "test"; from: Reg & V; to: number; zero: boolean };

export function compile(root: Code, q: V, initial: V) {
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
    let answers: (V | undefined)[] = [], due: { at: number; how: Due }[] = [];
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
        due.push({ at, how: "@" });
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
      due.push({ at, how: cast < 0 ? "@" : p ? "(@.0, @.1, #" + cast + " ∙ @.2)" : "#" + cast + " ∙ @" });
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
        return [{ tag: "arith", to: (z as any).i, op, a: x, b: y }, [z]];
      });
      answers.push(z);
      due.push({ at, how: "@" });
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
        due.push({ at, how: "@" });
        return z;
      }
      if (e.open) { answers.push(v); due.push({ at: -1, how: "refl" }); }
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
        due.push({ at: -1, how: "ticket·" + ticketed.get(old) + " s" });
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
      tickets.push({ code: c, env: e, value: own, answers: mine, due: owed.map(d => d.how) });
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
        end = { tag: "jump", block: target, ns, vs, answers: t.answers, due: t.due.map(d => {
          const at = (i: number) => "h" + ".1".repeat(n - 1 - i) + ".0";
          return d.how.replaceAll("@", d.at < 0 ? "" : at(d.at)).replace(/#(\d+)/g, (_, i) => at(+i));
        }) };
      }
      return t.lines.slice(start).reduceRight<Body>((rest, line) => line.tag === "test" ? rest : { tag: "line", line, rest }, end);
    };
  }

  link(initial);
  for (const b of blocks) b.body = build(b, [])(0);
  return { blocks, tickets, visits: () => visits, work: () => work };
}

const ops = ["addN", "subN", "mulN", "divN", "modN", "powN", "maxN", "minN", "xorN", "andN", "orN", "logN", "cmpN"];


// The names that the shared normal form gives to its nodes. Each instruction
// in a line is one call of intern, the outermost last.
const names = new Map<number, string>();
function nameCode(path: string) {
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
    names.set(calls[at - 1], line.slice(0, cut));
  }
  if (at !== calls.length) throw Error("lost count of the code");
}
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

function print(blocks: Block[], tickets: Ticket[]) {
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
  const trees = new Map<V, string>();
  function tree(v: V): string {
    if (!v.open) return `(known ${ground(v)})`;
    if (isReg(v)) return v.natural ? `(nat ${v.i})` : `(any ${v.i})`;
    const old = trees.get(v);
    if (old) return old;
    const text = v.k === Kind.Clos ? `T.clos (${codeText(v.c)}) ${tree(v.a)}` : `T.pair ${tree(v.a)} ${tree(v.b)}`, name = "t·" + trees.size;
    trees.set(v, name);
    out.push(`abbrev ${name} : Tree\n${name} = ${text}\n`);
    return name;
  }
  const word = (v: V) => isReg(v) ? `reg ${v.i}` : `T.lit ${v.n}`;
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
        const due = b.due.reduce((rest, d) => `(${d}, ${rest})`, "tt");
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
  tickets.forEach((t, i) => {
    const e = tree(t.env), b = tree(t.value), due = t.due.reduce((rest, d) => `(${d}, ${rest})`, "tt");
    text.push(`ticket·${i} : (s : Regs) → Gives (${codeText(t.code)}) (build s ${e}) (build s ${b})
ticket·${i} s = arrived (${codeText(t.code)}) ${e} ${b} [] 100000 (${list(t.answers.map(a => a ? "some " + tree(a) : "none"))}) (refl, λ s h. ${due}) s tt\n`);
  });
  text.push(`abbrev pub program : Program\nprogram = ${list(blocks.map(b => "block·" + b.index))}\n`);
  for (const b of blocks)
    text.push(`pub good·${b.index} : GoodBlock step quiet program block·${b.index}\ngood·${b.index} = ${proof(b.body)}\n`);
  text.push(`pub checked : Checked step quiet program\nchecked = ${blocks.reduceRight((r, b) => `(good·${b.index}, ${r})`, "tt")}\n`);
  return `-- Written by emit.ts.
from std.List use [], ◌∷◌
from std.Option use none, some
from std.Path use ◌≡◌, ◌∙◌, refl
use machine.Core as C
from machine.Core use V, atKey, textEq, putOp
from ops use ${ops.join(", ")}
from melted.Tree use Regs, Tree, build, known, nat, any, reg
use melted.Tree as T
from melted.Residual use Block, Program, leave, jump, down, arith, scan, unpair, unnum
from melted.Check use Checked, GoodBlock, refill
from melted.Facts use Gives
from melted.Theorem use arrived
use speed.Step
from speed.Step use step

abbrev pub quiet : V
quiet = C.pair (C.num 0) (C.pair (C.num 0) (C.num 0))

` + out.join("\n") + "\n" + text.join("\n");
}

// What a graph doesn't know: the arguments, the heap, the callers (TOP=1: there are none) and how many objects there are.
export function registers(argc: number) {
  let n = 0, v = 0;
  const args = Array.from({ length: argc }, () => new Reg(true, n++) as unknown as V);
  const any = () => new Reg(false, v++) as unknown as V;
  return { args, heap: any(), below: process.env.TOP ? nil : any(), made: new Reg(true, n++) as unknown as V };
}

if (import.meta.main) {
  nameCode(term + "/step");
  const { root } = loadCode(term + "/step"), q = pair(zero, nil);
  const m = entries(process.env.STARTS!).find(m => m.name === process.argv[2])!;
  const { args, heap, below, made } = registers(m.argc);
  const { blocks, tickets, visits, work } = compile(root, q, fill(m.state, args, heap, below, made));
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
  console.error(m.name, "blocks", blocks.length, "tickets", tickets.length, "visits", visits(), "checked", work());
  console.log(print(blocks, tickets));
}
