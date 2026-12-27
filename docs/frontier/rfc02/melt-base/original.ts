// Re-measure the original 16-trip experiment on the same machine. It
// starts after dispatch and saves only once. The n=0 row omits the trips.
import { strict as assert } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { emit, decode } from "../melt-sink/print";
import { num, nil, equal, field } from "../melt/values";
import { fill, ended } from "../melt/baseline";
import { input } from "../melt/check";
import { run } from "../melt/counter";

const dir = process.env.EVAL_WORK!;
const { m, constants, root } = emit();
function invoke(...cmd: string[]) {
  const p = Bun.spawnSync(cmd, { stderr: "inherit" });
  assert(p.success);
  return p.stdout.toString().trim();
}
invoke("bash", import.meta.dir + "/../melt-sink/build.sh", "calls");
const load = () => Number(readFileSync("/proc/loadavg", "utf8").split(" ")[0]);
const count = 1_000_000, results = [];
for (const n of [0, 16]) {
  let state = fill(m.state, [num(n)], m.state.a, nil);
  const cache = new Map();
  for (let k = 0; !ended(state); k++) {
    assert(k < 500);
    state = run(root, input(state), undefined, undefined, cache)!;
  }
  const value = field(field(state, 9).b.b.a, 2).n;
  for (let round = 0; round < Number(process.env.ROUNDS ?? 15); round++) {
    for (const mode of round % 2 ? ["fast", "plain"] : ["plain", "fast"]) {
      const start = load();
      const [ns, ...answer] = invoke(dir + "/calls", mode, String(n), String(count)).split(/\s+/);
      const finish = load();
      assert(Number(ns) > 0);
      if (mode === "plain") assert.equal(BigInt(answer[0]), value);
      else assert(equal(decode(answer.join(" "), constants), state));
      results.push({ n, round, mode, count, elapsed: Number(ns), start, finish });
    }
  }
  for (const mode of ["fast", "plain"]) {
    const rows = results.filter(x => x.mode === mode && x.n === n);
    const times = rows.map(x => x.elapsed / count).sort((a, b) => a - b);
    console.log(n, mode, times[times.length >> 1], Math.min(...rows.map(r => r.start)), Math.max(...rows.map(r => r.finish)));
  }
}
writeFileSync(dir + "/old.json", JSON.stringify(results) + "\n");
