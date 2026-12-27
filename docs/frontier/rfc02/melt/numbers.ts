// Compare the closed numeric rewrites with the unmodified Core terms.
// Include ties, mantissa carry, signed zero and half precision overflow.
// JULIA additionally checks the UInt64 conversions against rc1.
import { strict as assert } from "node:assert";
import { type Code, type V, Op, code, num, zero, pair, loadCode } from "./values";
import { run, stats } from "./counter";
import { tag } from "./entry";
import { specialise, parameter, start, execute } from "./specialise";

const reference: string[] = [];
let comparisons = 0;
function operation(name: string, args: V[]) {
  let root = code(Op.Closed, 0, loadCode(import.meta.dir + "/forms/" + name).root);
  const apply = (x: Code) => { root = code(Op.Applied, 0, root, x); };
  args.forEach((_, i) => apply(code(Op.Seq, 0, code(Op.Left), code(Op.Access, args.length - i - 1))));
  apply(code(Op.Right));
  const fixed = args.reduce((x, y) => pair(x, y), zero);
  const p = specialise(root, fixed, parameter(true), { numeric: true });
  assert(!p.reasons.length && p.blocks === 1);
  return (n: bigint) => {
    const x = num(n), result = run(root, pair(fixed, x));
    assert(result, name + " fuel");
    const got = execute(start(p, x), stats());
    assert.equal(got?.n, result.n, name + " at " + n);
    comparisons++;
    return result.n;
  };
}
const size = operation("size", []);
for (const k of [0, 1, 7, 53, 64]) {
  const trailing = operation("trailing", [num(k)]);
  for (const n of [0n, 1n, 2n, 24n, 255n, 256n, 1n << 63n, 1n << 1074n]) {
    trailing(n);
    if (k === 0) size(n);
  }
}
const samples = [0n, 1n, 2049n, 2051n, 65504n, 65519n, 65520n, 65521n,
  (1n << 24n) + 1n, (1n << 24n) + 3n, (1n << 53n) + 1n, (1n << 53n) + 3n,
  (1n << 64n) - 1n];
for (let format = 0; format < 3; format++) for (const sign of [0, 1]) {
  const bits = operation("number", [tag(format), num(sign)]);
  for (const n of samples) reference.push(String(bits(n)));
}
console.log(comparisons, "numeric rewrites matched Core");
if (process.env.JULIA) {
  const script = `
  for (F,U) in ((Float16,UInt16),(Float32,UInt32),(Float64,UInt64)), s in (false,true), n in ARGS
      x = F(parse(UInt64,n))
      println(reinterpret(U, s ? -x : x))
  end`;
  const p = Bun.spawnSync([process.env.JULIA, "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64",
    "-e", script, ...samples.map(String)], { stderr: "inherit" });
  assert(p.success);
  assert.deepEqual(p.stdout.toString().trim().split("\n"), reference);
  console.log(reference.length, "conversions matched Julia");
}
