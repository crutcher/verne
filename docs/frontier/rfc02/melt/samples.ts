// Test data and independent checks for the exported scalar examples.
import { strict as assert } from "node:assert";
import { type Code, type V, field, num, nil, pair, equal } from "./values";
import { type Bank, run } from "./counter";
import { entries, input, stack } from "./check";
import { source } from "./original";
import { ended, fill } from "./baseline";

export type Method = ReturnType<typeof entries>[number];
const signed = (n: bigint) => BigInt.asIntN(64, n);
const word = (n: bigint) => BigInt.asUintN(64, n);

export function samples(name: string, argc: number, count: number) {
  let seed = 20261227;
  function random() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return BigInt(seed >>> 0);
  }
  function wide() { return (random() << 32n) | random(); }
  return Array.from({ length: count }, () => {
    if (name === "gcds") {
      // Positive inputs keep subtraction terminating. A common factor
      // exercises high bits without making the ratio arbitrarily large.
      const scale = 1n + wide() % (1n << 58n);
      return [scale * (1n + random() % 23n), scale * (1n + random() % 23n)];
    }
    if (["s", "per_round", "pairs"].includes(name)) {
      const n = wide();
      return [signed(n) < 0n ? n : n % (name === "pairs" ? 8n : 16n)];
    }
    return Array.from({ length: argc }, wide);
  });
}

function expected(name: string, args: bigint[]) {
  const [x, y] = args.map(signed);
  switch (name) {
    case "s": case "per_round": return x > 0n ? x * (x + 1n) / 2n : 0n;
    case "pairs": return x > 0n ? x * (x - 1n) * (x - 2n) / 6n : 0n;
    case "gcds": {
      let a = x, b = y;
      while (b) [a, b] = [b, a % b];
      return a;
    }
    case ">": return x > y ? 1n : 0n;
    case "*": return x * y;
    case "f": return x + (x > 0n ? 1n : -1n);
    case "g": return x - 1n;
    case "two_boxes": return 3n * x + 2n;
    case "raise_word": return x;
    default: throw Error(name);
  }
}
export function result(name: string, args: bigint[], state: V) {
  const ending = field(state, 9).b;
  assert.equal(ending.a.n, name === "raise_word" ? 2n : 0n);
  const v = ending.b.a;
  assert.equal(v.a.n, 10n);
  assert.equal(field(v, 2).n, word(expected(name, args)), name);
}

// Reach the method through its own suite's zero-argument probe. Check that
// what we actually reached is an instance of the open entry pattern.
export function nested(m: Method, root: Code, cache: Bank) {
  const probe: Record<string, number> = {
    s: 3, gcds: 8, pairs: 10, ">": 1, "*": 9, per_round: 3, f: 1, two_boxes: 1, raise_word: 8, g: 2,
  };
  const label = "t" + String(probe[m.name]).padStart(3, "0");
  const id = source(m.suite).split("\n").find(l => l.startsWith("typeof⟨" + label + "⟩ = named "))!.split(" ")[3];
  const task = field(m.boot, 6).b.a.b, doing = field(task, 1), f = field(doing, 1);
  function set(v: V, i: number, x: V): V {
    return i ? pair(v.a, set(v.b, i - 1, x)) : pair(x, v.b);
  }
  const fn = set(f, 1, set(field(f, 1), 1, num(+id)));
  const call = set(set(doing, 1, fn), 2, nil);
  const tasks = field(m.boot, 6);
  const row = pair(tasks.b.a.a, set(task, 1, call));
  let s = set(m.boot, 6, pair(tasks.a, pair(row, tasks.b.b)));
  for (let i = 0; i < 200 && !ended(s); i++) {
    s = run(root, input(s), undefined, undefined, cache)!;
    const frames = stack(s);
    if (!frames.a.n || frames.b.a.a !== stack(m.state).b.a.a) continue;
    assert.equal(frames.b.b.a.n, 1n);
    let slots = field(frames.b.a, 2).b.b;
    const args = Array.from({ length: m.argc }, () => {
      const x = field(slots.b.a.b, 2);
      slots = slots.b.b;
      return x;
    });
    assert(equal(s, fill(m.state, args, s.a, frames.b.b)), label + " entry");
    return s;
  }
  throw Error(label + " missed " + m.name);
}
