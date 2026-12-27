// A fresh worker bounds the lifetime of each history and its graphs.
// Run source from the staged tree. Keep the historical ledger in git.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { previous, samples, type Sample } from "./sample";

const [task, group, ...args] = process.argv.slice(2);
const w = process.env.EVAL_WORK!;
const rows = samples[group as Sample];
assert(rows && /^[a-z]+$/.test(task));
const n = Number(process.env.WORKERS ?? 2);
assert(Number.isInteger(n) && n >= 1 && n <= 8);
const src = w + "/build/docs/frontier/rfc02/melt-hot/";
const out = w + "/" + group + "/" + [task, ...args].join("-");
mkdirSync(out, { recursive: true });
// Long runs can keep many different worlds alive at once. Overlap
// one such run with shorter programs, never two with one another.
const large = (id: string) => task === "score" && previous.get(id)! > 175000;
const queue = new Set([...rows].sort((a, b) => Number(large(b)) - Number(large(a))));
let busy = false;
const failed: string[] = [];
async function work() {
  while (queue.size) {
    const id = Array.from(queue).find(i => !busy || !large(i));
    if (!id) { await Bun.sleep(2000); continue; }
    queue.delete(id);
    const file = out + "/" + id + ".json";
    if (process.env.RESUME && existsSync(file)) continue;
    if (large(id)) busy = true;
    const p = Bun.spawn(["bun", src + task + ".ts", group, id, ...args], { stdout: "pipe", stderr: "pipe" });
    const [data, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
    if (large(id)) busy = false;
    try {
      assert.equal(code, 0, id);
      const summary = JSON.parse(data);
      assert.equal(summary.id, id);
      assert.equal(summary.moves, previous.get(id), id + " historical moves");
      assert.notEqual(summary.ending, "stops");
      writeFileSync(file, data);
      console.error(id, summary.moves);
    } catch (e) {
      failed.push(id);
      writeFileSync(out + "/" + id + ".log", err + "\n" + data + "\n" + e);
      console.error(id, "failed", code, err.slice(-240), String(e));
    }
  }
}
await Promise.all(Array.from({ length: n }, work));
if (failed.length) throw Error("Failed " + failed.join(" "));
