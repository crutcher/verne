// Print the loop that ../melt-sink made as a program of src/Fast.antt, next to
// the checked graph of the same method that emit.ts makes. Nothing here is
// trusted: the proof about the two is fast/Sum.antt, and AnTT checks it.
//   TOP=1 PATHS=1 STARTS=.../starts TERM_DIR=.../term bun fast.ts s
// SINK is the folder of melt-sink, if it isn't beside this one.
import { resolve } from "node:path";
import { type V, Kind, equal } from "../melt/values";
import { program, isReg } from "./emit";

const SINK = resolve(process.env.SINK ?? import.meta.dir + "/../melt-sink");
const { sink, hole, slot } = await import(SINK + "/sink.ts"), { cases, melt } = await import(SINK + "/cases.ts");
type Arg = number | bigint;
type Line = { op: string; dst: number; a: Arg; b: Arg };
type Theirs = { tree: V };
type Plan = { tag: "go"; costs: number[]; ops: Line[]; to: Theirs } | { tag: "if"; test: Line[]; yes: Plan; no: Plan };

export function fast(name: string) {
  const { root, methods } = cases(), graph = sink(melt(root, methods.find((m: { name: string }) => m.name === name)));
  const plans = graph.plans as Map<Theirs, Plan>, restores = graph.restores as Map<Theirs, Line[]>;
  const { blocks } = program(name).made;
  const word = (x: Arg) => typeof x === "bigint" ? "lit " + x : "reg " + x;
  const list = (xs: string[]) => xs.map(x => x + " ∷ ").join("") + "[]";
  const ops = new Set(["mov", "add", "sub"]);
  const sets = (xs: Line[]) => list(xs.map(l => {
    if (!ops.has(l.op) || l.dst < 0) throw Error("no line of Fast: " + l.op);
    return `set ${l.dst} ${l.op} (${word(l.a)}) (${word(l.b)})`;
  }));

  // Which of their registers holds each of ours, or undefined if the two
  // patterns differ. Trees that neither looks into stay what they are.
  function match(ours: (typeof blocks)[number], theirs: Theirs) {
    const words: string[] = [];
    function same(x: V, y: V): boolean {
      if (isReg(x)) {
        if (!x.natural) return !y.open || hole(y);
        const w = !y.open ? y.k === Kind.Num ? "lit " + y.n : undefined : hole(y) ? "reg " + slot(theirs, y) : undefined;
        if (w === undefined || (words[x.i] ??= w) !== w) return false;
        return true;
      }
      if (y.open && hole(y)) return false;
      if (x.k !== y.k) return false;
      if (x.k === Kind.Num) return x.n === y.n;
      if (x.k === Kind.Clos) return !x.open && !y.open && equal(x, y);
      return x === y || same(x.a, y.a) && same(x.b, y.b);
    }
    return same(ours.state, theirs.tree) ? words : undefined;
  }
  const at = (theirs: Theirs) => {
    const found = blocks.flatMap(b => { const words = match(b, theirs); return words ? [{ b, words }] : []; });
    if (!found.length) throw Error("a block of theirs is none of ours");
    // Where ours says that two numbers are equal and another block doesn't, the first.
    return found.reduce((x, y) => y.b.nats < x.b.nats ? y : x);
  };
  const heads: string[] = [];
  const plan = (t: Plan): string => {
    if (t.tag === "go") { const { b, words } = at(t.to); heads[b.index] ??= head(t.to, b, words); return `(go ${t.costs.length} (${sets(t.ops)}) ${b.index})`; }
    const [l] = t.test, op = l.op === "eq" ? "same" : l.op === "lt" ? "below" : l.op;
    if (t.test.length !== 1) throw Error("a test in more than one line");
    return `(branch ${op} (${word(l.a)}) (${word(l.b)})\n    ${plan(t.yes)}\n    ${plan(t.no)})`;
  };
  function head(theirs: Theirs, b: (typeof blocks)[number], words: string[]): string {
    heads[b.index] = "taken";
    const p = plans.get(theirs), body = p ? plan(p) : "leave";
    return heads[b.index] = `abbrev pub head·${b.index} : Head
head·${b.index} = record { state = M.block·${b.index}.state;
  restore = ${sets(p ? restores.get(theirs) ?? [] : [])};
  words = ${list(words)};
  trees = ${list(Array.from({ length: b.anys }, (_, i) => "any " + i))};
  plan = ${body} }
`;
  }
  for (const theirs of plans.keys()) { const { b, words } = at(theirs); if (!heads[b.index]) head(theirs, b, words); }
  if (heads.length !== blocks.length || heads.some(h => !h)) throw Error("a block of ours is in none of theirs");
  return `-- Written by fast.ts from the graph of ../melt-sink.
from std.List use List, [], ◌∷◌
from melted.Tree use lit, reg, any
from melted.Fast use Head, set, mov, add, sub, go, branch, leave, signed, below, same
use speed.M0 as M

${heads.join("\n")}
abbrev pub program : List Head
program = ${list(heads.map((_, i) => "head·" + i))}
`;
}
if (import.meta.main) console.log(fast(process.argv[2]));
