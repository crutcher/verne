// Append examples to the exact bytes given to the checker. Intern expected
// values against the old table so equal code and image constants are shared.
import { strict as check } from "node:assert";
import { writeFileSync } from "node:fs";
import { type Code, type V, Kind, zero, nil, equal, field } from "../melt/values";
import { examples } from "../melt/inputs";
import { samples } from "../melt/samples";
import { argumentsOf, instantiate } from "../melt/entry";
import { input } from "../melt/check";
import { run, stats, type Bank } from "../melt/counter";
import { enter, step } from "../melt-proved/run";
import type { selected } from "../melt-proved/trial";
import type { specialise } from "../melt-proved/emit";

export function trials(wire: string, key: string, index: number, root: Code, entry: ReturnType<typeof selected>,
                       graph: ReturnType<typeof specialise>["made"]) {
  const ls = wire.split("\n");
  const start = 1 + Number(ls[0]);
  const values = new Map(ls.slice(start+1,start+1+Number(ls[start])).map((x,i) => [x,i]));
  check.equal(values.size, Number(ls[start]));
  const extra: string[] = [], seen = new Map<V,number>();
  function id(v: V): number {
    const found = seen.get(v);
    if (found !== undefined) return found;
    check(!v.open && v.k !== Kind.Clos, "expected a Julia state made of numbers and pairs");
    const row = v.k === Kind.Num ? "0 " + v.n : "1 " + id(v.a) + " " + id(v.b);
    if (!values.has(row)) {
      values.set(row,values.size);
      if (v.k === Kind.Num) {
        check(v.n >= 0n && v.n < (1n << 128n));
        extra.push("0 " + (v.n >> 64n) + " " + BigInt.asUintN(64,v.n));
      } else extra.push(row);
    }
    const n = values.get(row)!;
    seen.set(v,n);
    return n;
  }

  const { state, name, ts, control } = entry;
  const cases: string[] = [];
  const bank: Bank = new Map();
  const counts = stats();
  let aliases = 0, writes = 0, moves = 0;
  const inputs = control ? samples(name,ts.length,32) : Array.from({length:8},(_,i) => examples(ts,i));
  for (const [trial,data] of inputs.entries()) {
    const alias = trial % 3 === 0;
    const { args, heap } = argumentsOf(state,ts,data,alias,100000 + 100*trial);
    const s = instantiate(state,args,heap,nil,control ? field(state,1).b.a.b.a : zero);
    const cursor = enter(graph.blocks[0],s,graph.bounded);
    const vector = (xs: V[]) => [xs.length,...Array.from(xs,v => id(v ?? zero))];
    const registers = [...vector(cursor.r.ns), ...vector(cursor.r.vs)];
    const states = [s];
    const edges: number[] = [];
    for (;;) {
      const jump = step(cursor,counts);
      if (!jump.state) {
        check(jump.why === "return" || jump.why === "throw", jump.why);
        break;
      }
      const previous = states.at(-1)!;
      const next = run(root,input(previous),undefined,undefined,bank);
      check(next && equal(jump.state,next), "reference state differs");
      if (!equal(next.a,previous.a)) {
        writes++;
        edges.push(states.length - 1, states.length);
      }
      states.push(next);
      check(states.length <= 10001);
    }
    const last = states.length - 1;
    moves += last;
    if (alias && ts.filter(t => t === "Vector").length > 1) aliases++;
    for (const b of new Set([0,1,...edges,Math.floor(last/2),Math.max(0,last-1),last,last+1,(1n<<64n)-1n])) {
      const n = typeof b === "bigint" ? last : Math.min(b,last);
      cases.push([...registers,b,n,id(states[n])].join(" "));
    }
  }
  const path = process.env.EVAL_WORK! + "/" + key;
  writeFileSync(path+".trials",[index,extra.length,...extra,cases.length,...cases,""].join("\n"));
  writeFileSync(path+".json",JSON.stringify({key,cases:cases.length,moves,writes,aliases}));
}
