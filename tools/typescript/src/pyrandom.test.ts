// Tests of tools/typescript/lib/pyrandom.ts: the numbers CPython 3's random.Random draws for the same seeds.
import { expect, test } from "bun:test";
import { PyRandom } from "../lib/pyrandom.ts";

test("randint draws as Python's Random(1) does", () => {
  const r = new PyRandom(1);
  expect([5, 0, 9, 14, 100, 1, 3, 1000000, 2 ** 31, 2 ** 32 - 1].map((t) => r.randint(0, t))).toEqual([
    1, 0, 4, 1, 63, 1, 3, 683244, 1630434966, 3387541014,
  ]);
});

test("seeds of 0 and of more than 32 bits", () => {
  const zero = new PyRandom(0);
  expect(Array.from({ length: 8 }, () => zero.randint(0, 9))).toEqual([6, 6, 0, 4, 8, 7, 6, 4]);
  const big = new PyRandom(2n ** 40n + 5n);
  expect(Array.from({ length: 8 }, () => big.randint(0, 9))).toEqual([8, 8, 4, 0, 8, 0, 2, 1]);
});

test("getrandbits and random", () => {
  const r = new PyRandom(7);
  expect(r.getrandbits(32)).toBe(1390851128n);
  expect(r.random()).toBe(0.9478653606090632);
});

test("randintBig draws as Python's randint does at any size", () => {
  // Python: r = random.Random(7); [r.randint(0, t) for t in [0, 1, 2**64 - 1, 2**64 - 1, 10**30, 2**200, 5]]
  const r = new PyRandom(7);
  const tops = [0n, 1n, (1n << 64n) - 1n, (1n << 64n) - 1n, 10n ** 30n, 1n << 200n, 5n];
  expect(tops.map((t) => r.randintBig(0n, t))).toEqual([
    0n, 0n, 12007621696699967246n, 691672907343361484n, 243219004536618414012314642266n,
    399006819711802072375996511403812424709698380176738991273945n, 1n,
  ]);
});

test("sample and shuffle draw as Python's do, both of sample's branches", () => {
  // Python: random.Random(S).sample(range(N), K) and Random(7).shuffle(list(range(10))). N = 100 and 5000 take
  // the redraw branch; N = 30 with K = 25, the pool's.
  const range = (n: number) => Array.from({ length: n }, (_, i) => i);
  expect(new PyRandom(0xcba0d8e8).sample(range(100), 4)).toEqual([69, 36, 23, 13]);
  expect(new PyRandom(5).sample(range(30), 25)).toEqual([19, 8, 23, 11, 25, 22, 27, 20, 16, 0, 14, 7, 1, 5, 3, 21, 18, 15, 6, 28, 17, 12, 24, 29, 9]);
  expect(new PyRandom(123).sample(range(5000), 30)).toEqual([
    428, 2192, 714, 3336, 2183, 882, 312, 3105, 4392, 4606, 2721, 2791, 425, 1307, 1106, 2762, 4595, 2734, 2008, 1341, 13, 3573, 717, 4895, 3093, 572, 54,
    2584, 3672, 835,
  ]);
  const x = range(10);
  new PyRandom(7).shuffle(x);
  expect(x).toEqual([8, 3, 1, 4, 7, 0, 9, 6, 2, 5]);
  expect(() => new PyRandom(1).sample(range(3), 4)).toThrow(RangeError);
});
