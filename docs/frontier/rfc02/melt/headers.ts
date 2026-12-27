// Additional checks for the repaired entry, outside the two tables.
// Put a vector inside a longer allocation. Name both objects by the
// task that made them and vary the offset, length and element values.
import { strict as assert } from "node:assert";
import { equal, field, loadCode, loadData, nil, num, one, pair } from "./values";
import { run } from "./counter";
import { term } from "./prepare";
import { dispatch, exported } from "./pool";
import { header, items, list, argumentsOf, instantiate, value } from "./entry";
import { stack, input } from "./check";
import { compile } from "./measure";
import { prefix } from "./prefix";
import { ended } from "./baseline";

const { root } = loadCode(term + "/step");
const boot = loadData(process.env.IMAGES + "/Programs");
const [, m] = [...exported("Programs", boot).entries].find(([, r]) =>
  r.header === "length(a::Vector{T}) where T @ Base essentials.jl:1296")!;
const bank = new Map();
const { state } = dispatch(root, boot, m.f!, ["Vector"], bank);
const { p } = compile(root, state, ["Vector"], false, true);
assert.deepEqual(p.reasons, []);
const made = (n: number) => pair(one, pair(nil, num(n)));
let checked = 0;
for (const offset of [0, 1, 4]) for (const n of [0, 1, 3, 9]) {
  const cells = Array.from({ length: n + offset }, (_, i) => BigInt(3 * i));
  const data = items(argumentsOf(boot, ["Vector"], [cells]).heap).at(-1)!.b;
  const h = header(nil, num(24), made(0), num(offset), num(n));
  const heap = list([...items(boot.a), pair(made(0), data), pair(made(1), h)]);
  const args = [value("Vector", made(1))];
  const s = instantiate(state, args, heap, nil, num(2));
  let ref = s;
  for (let k = 0; ; k++) {
    const next = run(root, input(ref), undefined, undefined, bank)!;
    const stop = prefix(p, s, k + 1);
    if (ended(next)) {
      assert.equal(stop.moves, k);
      assert.equal(stop.why, "return");
      assert(equal(stop.state, ref));
      assert(equal(field(next, 9).b.b.a, value("Int64", num(n))));
      checked++;
      break;
    }
    assert(k < 10 && stack(next).a.n);
    assert.equal(stop.why, "budget");
    assert.equal(stop.moves, k + 1);
    assert(equal(stop.state, next));
    ref = next;
  }
}
console.log(checked, "headers matched across all stops");
