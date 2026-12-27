// Execute a budget from method entry. A failed test of the budget is
// before every assignment on that path, so the old block is still valid.
import { strict as assert } from "node:assert";
import { type V, num, pair, field } from "../melt/values";
import { start, execute, type Program } from "../melt/specialise";
import { shortcut } from "../melt/native";
import { stats } from "../melt/counter";
import { width, type Arg } from "./words";
import { type Block, type Edge, type sink, type SetReg, type Recipe, hole, slot, terminal, opaque } from "./sink";

export type Visit = (b: Block, path: Edge, cost: number) => void;
export function drive(p: Program, { plans, restores, usesLog }: ReturnType<typeof sink>, entry: V, budget: number, visit?: Visit) {
  assert(Number.isSafeInteger(budget) && budget >= 0);
  const left = budget;
  const regs: bigint[] = [], log: (Recipe | bigint)[] = [];
  let b = p.entry, heap = entry.a;
  const initial = start(p, entry);
  assert(!initial.declined, "entry mismatch");
  // References to immutable trees (caller, vector identity, header fields)
  // travel as handles, distinct from all natural numbers.
  const refs: V[] = [];
  const value = (w: bigint) => w < 0n ? refs[Number(-w) - 1] : num(w);
  for (const x of b.args) if (hole(x) && x !== b.tree.a) {
    const d = slot(b, x);
    regs[d] = opaque(x) ? -BigInt(refs.push(initial.args[d])) : initial.args[d].n;
  }
  const get = (a: Arg) => typeof a === "number" ? regs[a] : a;
  function evalWord(l: SetReg) {
    const x = get(l.a), y = get(l.b);
    if (l.op !== "mov") assert(x >= 0n && y >= 0n);
    switch (l.op) {
      case "mov": return x;
      case "add": return BigInt.asUintN(64, x + y);
      case "sub": return BigInt.asUintN(64, x - y);
      case "plus": return x + y;
      case "product": return BigInt.asUintN(64, x * y);
      case "mul": return x * y;
      case "quot": return x / y;
      case "rem": return x % y;
      case "xor": return x ^ y;
      case "clz": return BigInt(x === 0n ? 64 : 64 - x.toString(2).length);
      case "signed": return BigInt(BigInt.asIntN(64, x) < BigInt.asIntN(64, y));
      case "lt": return BigInt(x < y);
      case "eq": return BigInt(x === y);
      default: throw Error(l.op);
    }
  }

  // Entry requires Int64 payloads. Also reserve space for at most one
  // allocation per move, or leave the wide maker to the exact machine.
  const maker = field(entry, 1).b.a.b.a.n;
  let fast = 0, rebuild = 0;
  const wide = usesLog && maker + BigInt(budget) >= width;
  while (!wide && !terminal(b)) {
    let path = plans.get(b)!;
    const before = fast;
    while (path.tag === "if") {
      for (const l of path.test) regs[l.dst] = evalWord(l);
      fast += path.test.length + 1;
      path = regs[path.test.at(-1)!.dst] ? path.yes : path.no;
    }
    fast += 2; // Compare the budget and branch.
    if (budget < path.costs.length) break;
    budget -= path.costs.length;
    fast++;
    for (const l of path.ops) {
      if (l.op === "put") {
        log.push(l.shape);
        for (const a of l.words) log.push(get(a));
        fast += 2 + l.words.length; // Store the shape and words, bump the pointer.
      } else {
        regs[l.dst] = evalWord(l);
        fast++;
      }
    }
    fast++; // Jump to the next head or the exit.
    visit?.(b, path, fast - before);
    b = path.to;
  }

  // Replay the writes in order, then instantiate the open subtrees
  // once, including saved values needed to resume the original code.
  let pos = 0;
  function restore(r: Recipe): V {
    if (typeof r === "number") return value(log[pos++] as bigint);
    if ("k" in r) return r;
    rebuild++;
    return pair(restore(r.a), restore(r.b));
  }
  if (usesLog) rebuild += 2; // Final comparison and branch on the journal cursor.
  while (pos < log.length) {
    rebuild += 3; // Compare, branch, dispatch on the shape.
    const at = pos;
    heap = shortcut(20, pair(restore(log[pos++] as Recipe), heap))!;
    rebuild += pos - at + 3; // Loads, pointer advance, outer pair and put.
  }
  for (const l of restores.get(b) ?? []) { regs[l.dst] = evalWord(l); rebuild++; }
  const args: V[] = [];
  function build(x: V): V {
    if (!x.open) return x;
    const i = slot(b, x);
    if (args[i]) return args[i];
    if (hole(x)) return args[i] = x === b.tree.a ? heap : value(regs[i]);
    rebuild++;
    return args[i] = pair(build(x.a), build(x.b));
  }
  let state = build(b.tree);
  const exact = stats();
  if (budget && !terminal(b)) {
    b.args.forEach(build);
    const cursor = { block: b, args };
    while (budget && !terminal(cursor.block)) {
      state = execute(cursor, exact)!;
      assert(state);
      budget--;
    }
    b = cursor.block;
  }
  const handoff = b.body.exit.tag === "handoff" ? b.body.exit.why : undefined;
  return { state, handoff, moves: left - budget, fast, rebuild, exact: exact.ops, ops: fast + rebuild + exact.ops + 1 };
}
