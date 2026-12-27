// Two ordinary call chains and an open recursion. Show actual depth
// changes, including the returns to known frames, against the interpreter.
import { strict as assert } from "node:assert";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { loadCode, loadData, equal, num, zero, nil, field } from "./values";
import { entries, input, stack } from "./check";
import { run, stats } from "./counter";
import { ended } from "./baseline";
import { dispatch, exported } from "./pool";
import { term, prepare } from "./prepare";
import { images, encodeImages } from "./images";
import { instantiate, value } from "./entry";
import { compile, inspect, trace } from "./measure";
import { execute, start } from "./specialise";
import { prefix } from "./prefix";

const { root } = loadCode(term + "/step");
const originals = entries(process.env.STARTS ?? prepare());
const work = mkdtempSync(join(process.env.EVAL_WORK!, "calls-"));
const cmd = [process.env.JULIA ?? "julia", "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64",
  "../definition/tools/export.jl", "--batch", "recur.jl", work];
const child = Bun.spawnSync(cmd, { cwd: import.meta.dir, stderr: "inherit" });
assert(child.success && /\b0 programs left out\b/.test(child.stdout.toString()));
images.Recur = work + "/RecurImage.antt";
const dir = encodeImages(["Recur"]);
const boot = loadData(dir + "/Recur");
const [object, row] = [...exported("Recur", boot).entries].find(([, m]) => m.name === "down")!;
const { state } = dispatch(root, boot, row.f!, ["Int64"], new Map());
assert.equal(field(stack(state).b.a, 7).b.b.n, BigInt(object));

for (const [name, entry, inputs] of [
  ["f", originals.find(m => m.name === "f")!.state, [0]],
  ["s", originals.find(m => m.name === "s")!.state, [1]],
  ["down", state, [0, 3, 128]],
] as const) {
  const { p, ms, instructions, blocks, kinds } = compile(root, entry, ["Int64"]);
  const { first, deepest } = inspect(p);
  console.log(name, { ms, instructions, blocks, kinds, depth: deepest.length, first: first.slice(0, 100) });
  for (const n of inputs) {
    const initial = instantiate(entry, [value("Int64", num(n))], entry.a, nil, zero);
    let s = initial;
    const cursor = start(p, s), cost = stats(), bank = new Map();
    let moves = 0, pushes = 0, pops = 0, peak = 1;
    const edges: string[] = [];
    for (;;) {
      const before = trace(stack(s));
      const q = execute(cursor, cost);
      const v = run(root, input(s), undefined, undefined, bank)!;
      if (!q) {
        if (cursor.handoff) assert(ended(v) && field(v, 9).b.a.n === 0n);
        else assert(first && !ended(v));
        const exact = prefix(p, initial, moves), longer = prefix(p, initial, moves + 1);
        assert.equal(exact.why, "budget");
        assert.equal(longer.why, cursor.handoff ?? "resume");
        for (const stop of [exact, longer]) {
          assert.equal(stop.moves, moves);
          assert(equal(stop.state, s));
        }
        console.log(name, n, { moves, peak, pushes, pops, exit: cursor.handoff ?? "resume",
          reads: cost.code + cost.defs, edges });
        break;
      }
      assert(equal(q, v));
      s = v;
      assert(++moves <= 10000 && !ended(s));
      const after = trace(stack(s));
      if (before.length === after.length) continue;
      if (after.length > before.length) pushes++; else pops++;
      peak = Math.max(peak, after.length);
      if (edges.length < 10) edges.push(before.at(-1) + " -> " + after.at(-1));
    }
  }
}
