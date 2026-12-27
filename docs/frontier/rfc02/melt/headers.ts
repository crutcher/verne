// Additional checks for the repaired entry, outside the two tables.
// Put a vector inside a longer allocation. Name both objects by the
// task that made them and vary the offset, length and element values.
import { strict as assert } from "node:assert";
import { equal, field, loadCode, loadData, nil, num, one, pair } from "./values";
import { run, stats } from "./counter";
import { term } from "./prepare";
import { dispatch, exported } from "./pool";
import { types as scalar, some, tag, set, header, items, list, argumentsOf, instantiate, value } from "./entry";
import { stack, input } from "./check";
import { compile } from "./measure";
import { prefix } from "./prefix";
import { start, execute } from "./specialise";
import { ended } from "./baseline";

const { root } = loadCode(term + "/step");
const boot = loadData(process.env.IMAGES + "/Programs");
const [, m] = [...exported("Programs", boot).entries].find(([, r]) =>
  r.header === "length(a::Vector{T}) where T @ Base essentials.jl:1296")!;
const bank = new Map();
const { state } = dispatch(root, boot, m.f!, ["Vector"], bank);
const phase = process.argv[2] ?? "storage";
const { p } = compile(root, pair(boot.a, state.b), ["Vector"], false, phase);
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

// Updating the second view must keep the first change, even when the
// headers differ. Include identical references and overlapping windows.
const extras = loadData(process.env.IMAGES + "/Extras");
const swap = exported("Extras", extras).entries.get(134)!;
const types = ["Vector", "Vector"] as const;
const base = dispatch(root, extras, swap.f!, [...types], bank).state;
const graph = compile(root, pair(extras.a, base.b), [...types], false, phase).p;
assert.deepEqual(graph.reasons, []);
const bytes = num(24), mem = made(0);
let comparisons = 0;
for (const [i, j, alias] of [[1, 1, 1], [1, 1, 0], [1, 2, 0], [3, 0, 0]]) {
  const words = [19n, 1n << 63n, 0n, (1n << 64n) - 1n, 20n];
  const data = items(argumentsOf(extras, ["Vector"], [words]).heap).at(-1)!.b;
  const rows = [pair(mem, data), pair(made(1), header(nil, bytes, mem, num(i), num(2)))];
  if (!alias) rows.push(pair(made(2), header(nil, bytes, mem, num(j), num(2))));
  const heap = list([...items(extras.a), ...rows]);
  const args = [value("Vector", made(1)), value("Vector", made(alias ? 1 : 2))];
  let s = instantiate(base, args, heap, nil, num(rows.length));
  const cursor = start(graph, s);
  assert(!cursor.declined);
  for (let k = 0; k < 2000; k++) {
    const next = run(root, input(s), undefined, undefined, bank)!;
    const got = execute(cursor, stats());
    if (ended(next)) {
      assert(!got && cursor.handoff === "return");
      const cells = items(field(items(next.a).at(-rows.length)!.b, 3));
      [words[i], words[j]] = [words[j], words[i]];
      assert.deepEqual(cells.map(x => field(x.b, 2).n), [...words, 99n]);
      break;
    }
    assert(got && equal(got, next));
    comparisons++;
    s = next;
  }
  assert.equal(cursor.handoff, "return");
  // A placed Int64 is legal, but outside the bits-only entry pattern.
  const placed = tag(15, scalar.Int64, tag(20, mem), num(8));
  rows[0] = pair(mem, set(data, 3, list([some(placed), ...items(field(data, 3)).slice(1)])));
  const other = instantiate(base, args, list([...items(extras.a), ...rows]), nil, num(rows.length));
  const stop = prefix(graph, other, 1);
  assert(stop.why === "decline" && stop.state === other && !stop.moves);
}
console.log(comparisons, "moves matched on shared stores. Four placed words declined.");
