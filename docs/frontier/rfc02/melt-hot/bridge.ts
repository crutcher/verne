// A check on the history reader independent of residual execution.
import { strict as assert } from "node:assert";
import { loadData, loadCode, pair, field, zero } from "../melt/values";
import { run, type Bank } from "../melt/counter";
import { input } from "../melt/check";
import { tag } from "../melt/entry";
import { term } from "../melt/prepare";
import { page } from "./record";
import { Encoder, same } from "./encode";

const [id, file, count] = process.argv.slice(2);
const g = page(id, 0), enc = new Encoder(g);
const start = loadData(file);
assert(same(start, enc.state(0)), "AnTT boot");
const { root } = loadCode(term + "/step");
const bank: Bank = new Map();
let answers = 0;
const n = Math.min(+count, g.moves);
for (let i = 0; i < n; i++) {
  const s = enc.state(i);
  const asked = field(field(s, 6).b.a.b, 1).a.n === 2n;
  if (asked) answers++;
  const log = g.get(g.roots[i + 1], "log");
  const env = asked ? pair(pair(zero, tag(1, enc.get(g.get(g.get(log, 0), 1)))), s) : input(s);
  const next = run(root, env, undefined, 1_000_000_000, bank);
  assert(next && same(next, enc.state(i + 1)), "Core move " + i);
}
console.log(id, "boot and", n, "moves agree, including", answers, "host answers");
