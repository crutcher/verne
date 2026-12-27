// Learn a function of the free argument from exact Int64 examples.
// Compare outcomes, so an exception is evidence too.
import assert from "node:assert/strict";

type Outcome = bigint | "OverflowError";
type Operation = "gcd" | "lcm";
export type Row = { line: number, width: number, op: Operation, args: [bigint, bigint], out: Outcome };
export type Law = { op: Operation, side: 0 | 1, fixed: bigint, result: string, lines: number[] };

export function parse(text: string): Row[] {
  return text.trim().split("\n").map(s => {
    const [l, w, op, a, b, y] = s.split("\t");
    assert(op === "gcd" || op === "lcm");
    return { line: Number(l), width: Number(w), op, args: [BigInt(a), BigInt(b)],
      out: y === "OverflowError" ? y : BigInt(y) };
  });
}

function fit(examples: Row[], side: 0 | 1) {
  const c = examples.find(r => r.out !== "OverflowError")?.out;
  const choices: [string, (x: bigint) => Outcome][] = [
    ["copy", x => x],
    ["abs", x => BigInt.asIntN(64, x < 0 ? -x : x)],
    ["checked_abs", x => x === -(1n << 63n) ? "OverflowError" : x < 0 ? -x : x],
  ];
  if (typeof c === "bigint") choices.unshift([c.toString(), () => c]);
  return choices.filter(([, evaluate]) => examples.every(r => evaluate(r.args[1-side]) === r.out))
    .map(([name]) => name);
}

export function infer(rows: Row[]): Law[] {
  const source = rows.filter(r => r.width === 64);
  const laws: Law[] = [];
  let groups = 0, ties = 0, eligible = 0;
  for (const op of new Set(source.map(r => r.op))) {
    const family = source.filter(r => r.op === op);
    for (const side of [0,1] as const) {
      for (const fixed of new Set(family.map(r => r.args[side]))) {
        const subset = family.filter(r => r.args[side] === fixed);
        const returns = subset.filter(r => r.out !== "OverflowError");
        groups++;
        if (!returns.length || new Set(subset.map(r => r.args[1-side])).size < 2) continue;
        eligible++;
        const lines = subset.map(r => r.line);
        const before = fit(returns, side);
        const after = fit(subset, side);
        const input = side === 0 ? fixed+",x" : "x,"+fixed;
        console.log(op+"("+input+")", before.join("|") || "none", "->", after.join("|") || "none",
          "lines", lines.join(","));
        if (after.length > 1) ties++;
        if (after.length === 1) laws.push({op, fixed, side, result: after[0], lines});
      }
    }
  }
  console.log({groups, eligible, noFit: eligible-ties-laws.length, ties, unique: laws.length});
  return laws;
}

// Compare the two directions independently before treating a constant as
// absorbing. Dispatch the resulting flat calls to Julia, never a nested call.
export function absorbers(laws: Law[]) {
  return laws.filter(l => l.side === 0 && l.result === String(l.fixed) &&
    laws.some(r => r.side === 1 && r.op === l.op && r.fixed === l.fixed && r.result === l.result));
}

if (import.meta.main) infer(parse(await Bun.file(process.argv[2]).text()));
