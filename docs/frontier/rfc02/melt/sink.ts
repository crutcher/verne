// A version of the second pass for open graphs and vector storage.
// Defer construction of complete states until a stop. At each boundary
// keep every unknown, including the observations of the heap. A pair
// stays live only if another instruction uses it as data.
import { strict as assert } from "node:assert";
import { type V, pair, zero, num, field } from "./values";
import { stack } from "./check";
import { type Program, start } from "./specialise";

type Block = Program["entry"];
type Path = Block["body"];
const hole = (x: V) => "op" in x;
type Registers = Set<number>;
function add(live: Registers, r: number | V) {
  if (typeof r === "number") live.add(r);
}

export function sink(p: Program, fused = false) {
  const live = new Map<Block, Registers>();
  const parents = new Map<Block, Set<Block>>();
  const targets = new Map<Block, Block>();
  const blocks = new Set([p.entry]);
  for (const b of blocks) {
    const need = new Set<number>();
    b.args.forEach((x,i) => { if (hole(x)) need.add(b.slots[i]); });
    live.set(b,need);
    targets.set(b,{ ...b });
    function find({exit}: Path) {
      if (exit.tag === "case") exit.arms.forEach(find);
      if (exit.tag !== "next") return;
      blocks.add(exit.block);
      if (!parents.has(exit.block)) parents.set(exit.block,new Set());
      parents.get(exit.block)!.add(b);
    }
    find(b.body);
  }
  assert.equal(blocks.size,p.blocks);
  let instructions = 0;

  // Work backwards through allocated copies, including temporaries
  // that break cycles. Every case still tests the original register.
  function prune(path: Path, liveIn: Registers): Path {
    const x = path.exit, used = new Set<number>();
    let exit: Path["exit"] = x;
    if (x.tag === "next") {
      for (const r of live.get(x.block)!) used.add(r);
      const copies: typeof x.copies = [];
      for (let i = x.copies.length; i--;) {
        const [dst,src] = x.copies[i];
        if (!used.delete(dst)) continue;
        used.add(src);
        copies.push(x.copies[i]);
      }
      instructions += copies.length;
      // The cursor's destination, not a materialised state, is the
      // result. Zero signals that this was a successful move.
      exit = { ...x, result: fused ? x.result : zero, block: targets.get(x.block)!, copies: copies.reverse() };
    } else if (x.tag === "case") {
      const arms = x.arms.map(arm => prune(arm,used));
      add(used,x.test);
      exit = { ...x, arms };
    }
    const lines: Path["lines"] = [];
    for (let i = path.lines.length; i--;) {
      const line = path.lines[i];
      if (!used.delete(line.dst)) continue;
      add(used,line.a);
      add(used,line.b);
      lines.push(line);
    }
    instructions += lines.length + 1;
    for (const r of used) liveIn.add(r);
    return { exit, lines: lines.reverse() };
  }

  // Start with unknowns alone and grow to a fixed point. This also
  // handles loops in helpers and joins with different incoming copies.
  const pending = new Set([...blocks].reverse());
  for (const b of pending) {
    pending.delete(b);
    const old = live.get(b)!, count = old.size;
    prune(b.body,old);
    if (old.size !== count) for (const parent of parents.get(b) ?? []) pending.add(parent);
  }
  instructions = 0;
  for (const b of blocks) {
    const used = new Set<number>();
    targets.get(b)!.body = prune(b.body,used);
    for (const i of used) assert(live.get(b)!.has(i) && b.slots.slice(0,b.args.length).includes(i));
  }
  const inputs = new Map([...live].map(([b,r]) => [targets.get(b)!,r] as const));
  return { ...p, entry: targets.get(p.entry)!, instructions, inputs };
}

// Carry expressions across moves, as in melt-sink. The extra cuts at
// joins bound duplication when many tests have a common continuation.
// A handoff can inspect the caller. Stop just before that move.
export function fuse(p: ReturnType<typeof sink>) {
  const cuts = new Set([p.entry]), incoming = new Map<Block,Block[]>();
  const heads = new Map<V,Set<bigint>>();
  let scratch = 0;
  for (const b of p.inputs.keys()) {
    const f = stack(b.tree).b.a;
    for (const n of b.slots) scratch = Math.max(scratch,n+1);
    function visit({exit:x}: Path) {
      if (x.tag === "case") return x.arms.forEach(visit);
      if (x.tag === "handoff") { cuts.add(b); return; }
      assert(x.tag === "next");
      const g = stack(x.block.tree).b.a;
      if (!incoming.has(x.block)) incoming.set(x.block,[]);
      incoming.get(x.block)!.push(b);
      if (f.a === g.a && field(g,1).n <= field(f,1).n) {
        if (!heads.has(g.a)) heads.set(g.a,new Set());
        heads.get(g.a)!.add(field(g,1).n);
      }
    }
    visit(b.body);
  }
  // Include the first visit as well. It can have a different register
  // layout from the target of a taken back edge.
  for (const b of p.inputs.keys()) {
    const f = stack(b.tree).b.a;
    if (heads.get(f.a)?.has(field(f,1).n)) cuts.add(b);
  }
  // Keep short diamonds inside a path. Cap the number of copies of a
  // shared continuation, including copies reached through prior joins.
  const paths = new Map<Block,number>();
  function copies(b: Block): number {
    if (cuts.has(b)) return 1;
    if (paths.has(b)) return paths.get(b)!;
    const n = incoming.get(b)!.reduce((n,a) => n+copies(a),0);
    if (n > 8) cuts.add(b);
    paths.set(b,n);
    return cuts.has(b) ? 1 : n;
  }
  for (const b of p.inputs.keys()) copies(b);
  const entries = new Map([...cuts].map(b => [b,{...b}]));
  // Every intermediate register has just one writer on this path.
  // A branch shares the registers computed before its test.
  function build(start: Path, regs: Map<number,number>, moves: number, tmp: number): Path {
    const lines: Path["lines"] = [];
    const get = (x: number) => {
      const v = regs.get(x);
      assert(v !== undefined,"missing input register");
      return v;
    };
    const operand = (x: V | number) => typeof x === "number" ? get(x) : x;
    let q = start;
    for (;;) {
      for (const l of q.lines) {
        if (l.op === "copy" && typeof l.a === "number") {
          regs.set(l.dst,get(l.a));
          continue;
        }
        lines.push({...l,a:operand(l.a),b:operand(l.b),dst:tmp});
        regs.set(l.dst,tmp++);
      }
      const x = q.exit;
      if (x.tag === "case") {
        const arms = x.arms.map(a => build(a,new Map(regs),moves,tmp));
        return {lines,exit:{...x,test:operand(x.test),arms}};
      }
      if (x.tag === "handoff") {
        assert.equal(moves,0);
        return {lines,exit:x};
      }
      assert(x.tag === "next" && ++moves <= p.blocks);
      for (const [d,s] of x.copies) regs.set(d,get(s));
      const b = entries.get(x.block);
      if (!b) {
        q = x.block.body;
        continue;
      }
      // Assign the live inputs of the next cut in parallel. Save an
      // old destination in a temporary only to break a cycle.
      const pending = new Map<number,number>(), copies: [number,number][] = [];
      b.args.forEach((v,i) => {
        const d = b.slots[i];
        if (hole(v) && get(d) !== d) pending.set(d,get(d));
      });
      while (pending.size) {
        const sources = new Set(pending.values());
        const free = [...pending.keys()].find(i => !sources.has(i));
        if (free !== undefined) {
          copies.push([free,pending.get(free)!]);
          pending.delete(free);
        } else {
          const saved = pending.keys().next().value!;
          copies.push([tmp,saved]);
          for (const [d,s] of pending) if (s === saved) pending.set(d,tmp);
          tmp++;
        }
      }
      return {lines,exit:{...x,block:b,result:num(moves),copies}};
    }
  }
  for (const [b,d] of entries) {
    const regs = new Map<number,number>();
    // A composite argument can be made locally from holes. Passing it
    // from every predecessor keeps large states live on the hot path
    // just because an exceptional arm might need them.
    const init: Path["lines"] = [], slots = new Map(b.args.map((v,i) => [v,b.slots[i]]));
    let tmp = scratch;
    function bind(v: V): V | number {
      if (!v.open) return v;
      const d = slots.get(v)!;
      assert(d !== undefined);
      if (regs.has(d)) return regs.get(d)!;
      if (hole(v)) regs.set(d,d);
      else {
        const a = bind(v.a), second = bind(v.b);
        init.push({op:"pair",i:0,a,b:second,dst:tmp});
        regs.set(d,tmp++);
      }
      return regs.get(d)!;
    }
    for (const r of p.inputs.get(b)!) bind(b.args[b.slots.indexOf(r)]);
    d.body = build(b.body,regs,0,tmp);
    d.body.lines.unshift(...init);
  }
  // A pair used only at an intermediate stop is dead on the fused path.
  return sink({...p,entry:entries.get(p.entry)!,blocks:cuts.size},true);
}

// The recipe at a stop is the destination's pattern. Share subtrees
// within it. Only a hole reads a register.
export function restore(cursor: ReturnType<typeof start>) {
  const b = cursor.block, values = new Map<V,V>();
  b.args.forEach((x,i) => { if (hole(x)) values.set(x,cursor.args[b.slots[i]]); });
  let pairs = 0;
  function build(x: V): V {
    if (!x.open) return x;
    const known = values.get(x);
    if (known) return known;
    assert(!hole(x), "missing register");
    const made = pair(build(x.a),build(x.b));
    values.set(x,made);
    pairs++;
    return made;
  }
  return { state: build(b.tree), pairs };
}
