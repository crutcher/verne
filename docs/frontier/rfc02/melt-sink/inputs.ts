// Write the interpreter's real input tables. Start after dispatch, just
// like the residual graph. The fixed quiet value selects thread zero.
import { writeFileSync } from "node:fs";
import { type V, Kind, num, nil } from "../melt/values";
import { fill } from "../melt/baseline";
import { term } from "../melt/prepare";
import { Player } from "../one-evaluator/play";

export function wire(entry: V, n: number, file: string) {
  const p = new Player("", term + "/step", term + "/see");
  const ids = new Map<V, number>();
  function id(x: V): number {
    if (ids.has(x)) return ids.get(x)!;
    if (x.k === Kind.Clos) throw Error("expected data");
    const i = x.k === Kind.Num ? p.num(x.n) : p.pair(id(x.a), id(x.b));
    ids.set(x, i);
    return i;
  }
  const s = fill(entry, [num(n)], entry.a, nil);
  writeFileSync(file, p.g.input([[1000000000, 500000000, p.step, p.see, id(s), p.quiet].join(" ")]));
}
