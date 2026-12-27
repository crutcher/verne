// A register needed only when stopping can sometimes be reconstructed
// from a newer sum or difference. Intersect the recipes at every join.
import { isDeepStrictEqual } from "node:util";
import type { Block, Edge, Plan, SetReg } from "./sink";
import type { Expr } from "./words";

type Row = Map<number, Expr>;
function inverse(out: Row, dst: number): SetReg | undefined {
  const a = out.get(dst);
  if (typeof a === "bigint") return { dst, op: "mov", a, b: 0n };
  if (typeof a !== "number") return;
  let recipe: SetReg | undefined;
  for (const [r, x] of out) {
    if (typeof x !== "object" || (x.op !== "add" && x.op !== "sub")) continue;
    if (x.a !== a && (x.op !== "add" || x.b !== a)) continue;
    const y = x.a === a ? x.b : x.a;
    const b = typeof y === "bigint" ? y : [...out].find(([, v]) => v === y)?.[0];
    if (b === undefined || b === dst) continue;
    recipe = { dst, op: x.op === "add" ? "sub" : "add", a: r, b };
    if (typeof b === "bigint") break;
  }
  return recipe;
}

export function recover(entry: Block, plans: Map<Block, Plan>, rows: Map<Edge, Row>,
                        pinned: ReadonlySet<Block> = new Set()) {
  const restores = new Map<Block, SetReg[]>();
  for (const [head, plan] of plans) {
    if (head === entry || pinned.has(head)) continue;
    const incoming = [...rows].filter(([e]) => e.to === head);
    const exits: Edge[] = [], used = new Set<number | bigint>();
    function walk(t: Plan) {
      if (t.tag === "if") {
        for (const l of t.test) { used.add(l.a); used.add(l.b); }
        walk(t.yes);
        walk(t.no);
      } else if (!plans.has(t.to)) exits.push(t);
      else {
        for (const l of t.ops) {
          if (l.op === "put") l.words.forEach(x => used.add(x));
          else { used.add(l.a); used.add(l.b); }
        }
        for (const [r, x] of rows.get(t)!) if (r === x) used.add(r);
      }
    }
    walk(plan);
    const pending = new Map<number, SetReg>();
    for (const r of incoming[0][1].keys()) {
      if (used.has(r)) continue;
      const l = inverse(incoming[0][1], r);
      if (l && incoming.every(([, row]) => isDeepStrictEqual(l, inverse(row, r)))) pending.set(r, l);
    }
    const restore: SetReg[] = [];
    while (pending.size) {
      const known = (r: number | bigint) => typeof r === "bigint" || !pending.has(r);
      const l = [...pending.values()].find(l => known(l.a) && known(l.b));
      if (!l) break; // Leave cycles in registers.
      pending.delete(l.dst);
      restore.push(l);
      for (const [e] of incoming) e.ops = e.ops.filter(o => o.op === "put" || o.dst !== l.dst);
    }
    restores.set(head, restore);
    for (const e of exits) e.ops.unshift(...restore);
  }
  return restores;
}
