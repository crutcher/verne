// Exercise the last writable cell and overlapping views independently
// of the draws. Use the same Core comparison and wire path as trial.ts.
import { strict as assert } from "node:assert";
import { resolve } from "node:path";
import { equal, field, loadCode, nil, num, one, pair } from "../melt/values";
import { type Bank, run, stats } from "../melt/counter";
import { term } from "../melt/prepare";
import { header, items, list, argumentsOf, instantiate, value } from "../melt/entry";
import { input } from "../melt/check";
import { ended } from "../melt/baseline";
import { selected } from "./trial";
import { specialise, storeLimit } from "./emit";
import { audit, enter, step } from "./run";
import { wire } from "./input";

const { root } = loadCode(term + "/step");
const { state, name, ts } = selected(root, "old", 4);
assert.equal(name, "swap_first!");
const p = specialise(root, state, ts);
const { blocks, bounded } = p.made;
assert.equal(audit(blocks).first, "");
assert.equal(bounded.size, 2);
const bench = resolve(import.meta.dir, "../../../../bazel-bin/docs/frontier/rfc02/melt-proof/checker/bench/bench");
const verdict = Bun.spawnSync([bench], { stdin: Buffer.from(wire(p).data), stderr: "inherit" });
assert(verdict.success && verdict.stdout.toString().trim() === "1");

const bank: Bank = new Map(), counts = stats();
const made = (n: number) => pair(one, pair(nil, num(n)));
const mem = made(0);
let checked = 0;
for (const i of [0, 1, storeLimit - 1]) for (const j of [0, 2, storeLimit - 1]) {
  const words = Array.from({ length: storeLimit - 1 }, (_, k) => (1n << 64n) - 1n - BigInt(k));
  function start(data: bigint[]) {
    const cells = items(argumentsOf(state, ["Vector"], [data]).heap).at(-1)!.b;
    const view = (k: number) => header(nil, num(24), mem, num(k), one);
    const rows = [pair(mem, cells), pair(made(1), view(i)), pair(made(2), view(j))];
    const args = [value("Vector", made(1)), value("Vector", made(2))];
    return instantiate(state, args, list([...items(state.a), ...rows]), nil, num(rows.length));
  }
  // argumentsOf adds one spare cell. A wider store should decline.
  assert.throws(() => enter(blocks[0], start([...words, 5n]), bounded), /store capacity/);
  let s = start(words);
  const cursor = enter(blocks[0], s, bounded);
  for (let k = 0; ; k++) {
    assert(k < 2000);
    const next = run(root, input(s), undefined, undefined, bank)!;
    const got = step(cursor, counts);
    if (ended(next)) {
      assert.equal(got.why, "return");
      const cells = items(field(items(next.a).at(-3)!.b, 3));
      words.push(99n);
      [words[i], words[j]] = [words[j], words[i]];
      assert.deepEqual(cells.map(x => field(x.b, 2).n), words);
      break;
    }
    assert(got.state && equal(got.state, next));
    checked++;
    s = next;
  }
}
console.log(checked, "matched moves, nine swaps, nine over-capacity declines");
