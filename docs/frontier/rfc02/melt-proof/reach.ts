// How far do the graphs of emit.ts get? A graph that stops at once passes the check, so this has to be measured.
// Runs each graph as `exec` in src/Residual.antt says, on sample inputs, and holds the state where it stops against
// our interpreter of Core after as many moves.
//   STARTS=.../starts TERM_DIR=.../work bun reach.ts [METHOD ...]
// Each method is called by a small program of ours, and the count ends when its frame is gone. TOP=1: nobody calls it.
import { strict as assert } from "node:assert";
import { type V, Kind, num, pair, nil, zero, equal, calc, loadCode } from "../melt/values";
import { shortcut } from "../melt/native";
import { entries, stack } from "../melt/check";
import { fill, ended } from "../melt/baseline";
import { samples, nested } from "../melt/samples";
import { type Bank, run, stats } from "../melt/counter";
import { term } from "../melt/prepare";
import { compile, registers } from "./emit";

type Compiled = ReturnType<typeof compile>;
type Block = Compiled["blocks"][number];
type Regs = { n: bigint[]; v: V[] };
const isReg = (v: any): v is { natural: boolean; i: number } => typeof v.natural === "boolean";

function build(t: V, r: Regs): V {
  if (!t.open) return t;
  if (isReg(t)) return t.natural ? num(r.n[t.i]!) : r.v[t.i]!;
  return pair(build(t.a, r), build(t.b, r));
}
// Fill the registers of the first block from a state, and check everything else in it.
function enter(t: V, x: V, r: Regs) {
  if (!t.open) return assert(equal(t, x), "another program, or another method");
  if (isReg(t)) { if (t.natural) { assert(x.k === Kind.Num); r.n[t.i] = x.n; } else r.v[t.i] = x; return; }
  assert(x.k === Kind.Pair);
  enter(t.a, x.a, r); enter(t.b, x.b, r);
}
// One block: where it jumps, or why it stops.
function walk(b: Block, r: Regs): { block: Block; regs: Regs } | string {
  r = { n: [...r.n], v: [...r.v] };
  const word = (x: V) => isReg(x) ? r.n[x.i]! : x.n;
  for (let p = b.body;;) switch (p.tag) {
    case "leave": return p.why;
    case "jump": { const { ns, vs } = p; return { block: p.block, regs: { n: ns.map(word), v: vs.map(t => build(t, r)) } }; }
    case "down": { const x = r.n[p.from]!; if (x) r.n[p.to] = x - 1n; p = x ? p.no : p.yes; break; }
    case "line": {
      const l = p.line;
      if (l.tag === "arith") r.n[l.to] = calc(l.op, word(l.a), word(l.b));
      else if (l.tag === "scan") { const x = shortcut(l.op, build(l.e, r)); if (!x) return "a shortcut declined"; r.v[l.to] = x; }
      else {
        const x = r.v[l.from]!;
        if (l.tag === "unpair") { if (x.k !== Kind.Pair) return "not a pair"; r.v[l.l] = x.a; r.v[l.r] = x.b; }
        else { if (x.k !== Kind.Num) return "not a number"; r.n[l.to] = x.n; }
      }
      p = p.rest;
    }
  }
}
const depth = (s: V) => { let n = 0; for (let xs = stack(s); xs.a.n; xs = xs.b.b) n++; return n; };
const made = (s: V) => s.b.a.b.a.b.a;  // the first maker's count
const { root } = loadCode(term + "/step"), quiet = pair(zero, nil);
function reach(m: ReturnType<typeof entries>[number], program: Compiled, count: number) {
  let done = 0, all = 0, whole = 0;
  const why = new Map<string, number>();
  const caller = process.env.TOP ? undefined : nested(m, root, new Map()), frames = caller ? depth(caller) : 1;
  const over = (s: V) => ended(s) || depth(s) < frames;
  for (const args of samples(m.name, m.argc, count)) {
    const s = caller ? fill(m.state, args.map(a => num(a)), caller.a, stack(caller).b.b, made(caller)) : fill(m.state, args.map(a => num(a)), m.state.a, nil, num(3)), cache: Bank = new Map();
    let regs: Regs = { n: [], v: [] }, block = program.blocks[0]!, moves = 0, said = "";
    enter(block.state, s, regs);
    while (moves < 5000) {
      const next = walk(block, regs);
      if (typeof next === "string") { said = next; break; }
      ({ block, regs } = next); moves++;
      if (over(build(block.state, regs))) { said = "over"; break; }
    }
    let x = s, k = 0, total = 0;
    while (!over(x) && k < 5000) {
      if (k === moves) assert(equal(x, build(block.state, regs)), m.name + ": another state after " + moves);
      x = run(root, pair(quiet, x), stats(), undefined, cache)!; k++;
    }
    if (k === moves) assert(equal(x, build(block.state, regs)), m.name + ": another state after " + moves);
    done += moves; all += k; if (moves >= k - 1) whole++;
    why.set(said, (why.get(said) ?? 0) + 1);
  }
  return { done, all, whole, why };
}
if (import.meta.main) {
  const wanted = process.argv.slice(2), count = Number(process.env.SAMPLES ?? 20);
  console.log("method\tblocks\tcalls\tmoves done\tof\tcalls up to the last move\tstops");
  for (const m of entries(process.env.STARTS!)) {
    if (wanted.length && !wanted.includes(m.name)) continue;
    const { args, heap, below, made } = registers(m.argc);
    try {
      const p = compile(root, quiet, fill(m.state, args, heap, below, made)), r = reach(m, p, count);
      console.log([m.name, p.blocks.length, count, r.done, r.all, r.whole, [...r.why].map(([w, n]) => w + " " + n).join(", ")].join("\t"));
    } catch (err) { console.log(m.name + "\t" + (err as Error).message); }
  }
}
