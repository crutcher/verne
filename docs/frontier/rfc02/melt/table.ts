// Run one method at a time in a fresh process. A timeout or crash stays
// in the denominator. Keep raw rows outside the source tree.
import { strict as assert } from "node:assert";
import { appendFileSync, writeFileSync } from "node:fs";
import { lot } from "./draw";
import { encodeImages } from "./images";
import { methods, prepare } from "./prepare";
import { tests } from "./check";
import { memoExample } from "./audit";
import { compare } from "./compare";
import type { measure } from "./measure";

export type Row = ReturnType<typeof measure>;
const work = process.env.EVAL_WORK;
function trial(index: number, phase: string) {
  const start = performance.now();
  const p = Bun.spawnSync(["timeout", "-k", "2s", "598s", "bun", import.meta.dir + "/measure.ts", String(index), phase],
    { stderr: "inherit" });
  const seconds = (performance.now() - start) / 1000;
  if (!p.success) {
    const why = p.exitCode === 124 ? "timeout" : "worker exit " + p.exitCode;
    const fresh = index >= 40;
    const name = methods[index]?.name ?? lot(fresh)[index - (fresh ? 40 : 10)].header.split("(")[0];
    return { index, name, first: why, seconds };
  }
  const row: Row = JSON.parse(p.stdout.toString());
  assert.equal(row.index, index);
  return { ...row, seconds };
}

export function show(row: ReturnType<typeof trial>) {
  const { name, first, seconds, index } = row;
  const graph = "instructions" in row ? [row.blocks, row.instructions, row.ms,
    (row.comparison ? 2 : 1) * row.empty.checked + row.suspended.checked,
    JSON.stringify(row.ending)] : ["-", "-", "-", "-", "-"];
  console.log([index < 10 ? "old" : (index - 10) % 30 + 1, name, ...graph, seconds.toFixed(2), first || "melt"].join("\t"));
}

if (import.meta.main) {
  assert(work, "Set EVAL_WORK");
  const which = process.argv[2] ?? "all";
  const fresh = which === "fresh";
  const rows = lot(fresh);
  assert(["all", "controls", "draw", "fresh"].includes(which));
  tests();
  memoExample();
  if (which !== "draw" && !fresh) process.env.STARTS ??= prepare();
  if (which !== "controls") process.env.IMAGES ??= encodeImages([...new Set(rows.map(r => r.suite))]);
  console.log("STARTS", process.env.STARTS, "IMAGES", process.env.IMAGES);
  const phases = fresh ? ["numeric"] : process.argv[3] ? [process.argv[3]] : ["before", "after"];
  for (const phase of phases) {
    assert(["before", "after", "storage", "wide", "lists", "numeric"].includes(phase));
    const file = work + "/" + phase + "-" + which + ".jsonl";
    console.log(phase, file);
    console.log("rank\tmethod\tblocks\tsize\tms\tchecks\tendings\tseconds\tfirst stop");
    writeFileSync(file, "");
    let old = 0, blind = 0, returned = 0;
    for (let index = fresh ? 40 : 0; index < (fresh ? 70 : 40); index++) {
      if (which === "controls" && index >= 10 || which === "draw" && index < 10) continue;
      const row = trial(index, phase);
      appendFileSync(file, JSON.stringify(row) + "\n");
      if (!row.first) index < 10 ? old++ : blind++;
      if (fresh && !row.first && "ending" in row && 2 * (row.ending.return ?? 0) >= row.count) returned++;
      show(row);
    }
    if (which !== "controls") console.log("Blind", blind, "/ 30");
    if (fresh) console.log("Melted and returned at least half", returned, "/ 30");
    if (which !== "draw" && !fresh) console.log("Controls", old, "/ 10");
  }
  if (phases.length === 2)
    compare(work + "/before-" + which + ".jsonl", work + "/after-" + which + ".jsonl");
}
