// The eight fresh trials depend on the argument types and positions
// alone. Start with small nonzero lengths, indices, steps and divisors.
// Keep equal and increasing bounds, then try zero and reverse order.
import type { Type } from "./entry";

const words = [[1], [2], [1, 2, 3, 4], [2, 3, 4, 5], [2, 2, 4, 4],
  [1, 3, 3, 5], [0, 1, 2, 3], [4, 3, 2, 1]];
const lengths = [3, 4, 4, 5, 5, 6, 0, 1];

export function examples(ts: Type[], trial: number) {
  const row = words[trial];
  let scalar = 0;
  return ts.map((t, i) => {
    if (t === "Bool") return BigInt((trial + i) % 2);
    if (t === "Char") return BigInt("01aAzZ !".charCodeAt(trial)) << 24n;
    if (t === "Vector")
      return Array.from({ length: lengths[trial] }, (_, j) => BigInt(1 + (trial + i + j) % 5));
    return BigInt(row[Math.min(scalar++, row.length - 1)]);
  });
}
export function example(ts: Type[], n: number) {
  // Small natural words exercise lengths and bounds without asking
  // internal allocation helpers for an arbitrary number of bytes.
  const words = [1n, 2n, 0n, 3n, 4n, 7n, 5n, 6n];
  const lengths = [2, 0, 1, 4, 3, 1, 0, 2];
  return ts.map((t, i) => {
    if (t === "Bool") return BigInt(n % 2);
    if (t === "Char") return BigInt(32 + n) << 24n;
    if (t === "Vector") return Array.from({ length: lengths[(n + 2 * i) % 8] },
      (_, j) => BigInt.asUintN(64, BigInt(4 + i - j * 7)));
    return words[(n + i) % 8];
  });
}
