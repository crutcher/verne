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
