// Fresh run by default. Each child handles at most eight images. One slow
// batch gets a second chance as singles. A missing answer fails the run.
import { strict as assert } from "node:assert";
import { existsSync, mkdtempSync } from "node:fs";
import { batches, lot, read } from "./lot";

const opt = process.argv.slice(2), here = import.meta.dir;
assert(process.env.EVAL_WORK, "Set EVAL_WORK to the scratch directory");
const dir = opt[0] === "--compare" ? opt[1] : mkdtempSync(process.env.EVAL_WORK + "/draw-");
assert(dir);
console.log("Results in", dir);

async function run(seconds: number, script: string, ...args: string[]) {
  const p = Bun.spawn(["timeout", "-k", "2s", String(seconds), process.execPath, here + "/" + script, ...args],
    {stdout: "inherit", stderr: "inherit"});
  return (await p.exited) === 0;
}

if (opt[0] !== "--compare") {
  const jobs = batches();
  async function worker() {
    for (;;) {
      const job = jobs.shift();
      if (!job) return;
      if (!await run(235, "run.ts", dir, ...job.ids)) {
        for (const id of job.ids) {
          if (!existsSync(dir + "/" + id + ".json")) assert(await run(150, "run.ts", dir, id), id);
        }
      }
    }
  }
  const results = await Promise.allSettled([worker(), worker()]);
  for (const r of results) if (r.status === "rejected") throw r.reason;
}
assert(lot.every(c => existsSync(dir + "/" + c.id + ".json")));
const summary = mkdtempSync(dir + "/tables-");
assert(await run(30, "summary.ts", dir, summary));
for (const f of ["images.tsv", "losses.tsv"]) {
  assert(read(summary + "/" + f) === read(here + "/results/" + f), "Different " + f + " in " + summary);
}
console.log("Both tables match.");
