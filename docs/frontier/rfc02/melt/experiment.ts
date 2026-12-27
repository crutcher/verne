// One bounded worker at a time. Use --read DIR to recheck archived rows.
// Standard output contains just the Markdown tables.
import { strict as assert } from "node:assert";
import { resolve } from "node:path";
import { check, load, type Trial } from "./compare";
import { encodeImages } from "./images";
import { prepare } from "./prepare";
import { lot } from "./draw";

const phases = ["after", "storage", "wide", "lists", "numeric"];
const labels = ["Header", "Store", "Widen", "Lists", "Numbers"];
const args = process.argv.slice(2);
const read = args.indexOf("--read");
const old = !args.includes("--fresh"), fresh = !args.includes("--old");
assert(old || fresh);
const dir = read < 0 ? process.env.EVAL_WORK : args[read + 1];
assert(dir, "Set EVAL_WORK or give --read DIR");

if (read < 0) {
  process.env.SAMPLES = "32";
  if (old) process.env.STARTS ??= prepare();
  const picks = [...(old ? lot() : []), ...(fresh ? lot(true) : [])];
  process.env.IMAGES ??= encodeImages([...new Set(picks.map(p => p.suite))]);
}
function pass(phase: string, group: "all" | "fresh") {
  if (read < 0) {
    const p = Bun.spawnSync(["bun", import.meta.dir + "/table.ts", group, phase], { stderr: "inherit" });
    process.stderr.write(p.stdout);
    assert(p.success, phase);
  }
  const rows = load(resolve(dir!, phase + "-" + group + ".jsonl"));
  assert.equal(rows.length, group === "all" ? 40 : 30);
  for (const [i, r] of rows.entries()) {
    assert.equal(r.index, group === "all" ? i : i + 40);
    if (r.kinds) assert.equal(r.count, r.index < 10 ? 32 : 8);
  }
  check(rows, phase);
  return rows;
}

function sameTrial(a: Trial, b: Trial) {
  if (!a.kinds || !b.kinds) return;
  for (const k of ["name", "nodes", "count", "ending", "exceptions", "traces"] as const)
    assert.deepEqual(a[k], b[k]);
  for (const t of ["empty", "suspended"] as const)
    for (const k of ["moves", "checked", "raw", "last"] as const) assert.deepEqual(a[t][k], b[t][k]);
}
const row = (...cells: (string | number)[]) =>
  console.log("| " + cells.map(x => String(x).replaceAll("|", "\\|")).join(" | ") + " |");
function header(...xs: string[]) {
  row(...xs);
  row(...xs.map(() => "---"));
}
const tick = (name: string) => "`" + name + "`";
const size = (r: Trial) => r.kinds ? r.blocks + "/" + r.instructions : "–";
const returns = (r: Trial) => r.ending?.return ?? 0;
const half = (r: Trial) => !r.first && returns(r) * 2 >= r.count;
function cause(r: Trial) {
  if (!r.first) return "yes";
  for (const [start, name] of [["attempt 0 ", "index"], ["attempt 15 ", "length"],
    ["block limit", "blocks"], ["fork limit", "forks"], ["definition stop", "stop"]])
    if (r.first.startsWith(start)) return name;
  return r.first.split(" at ")[0];
}

if (old && fresh) console.log("# Graph sizes and outcomes\n\nSee the [measurement rules](README.md).\n");
if (old) {
  const runs = phases.map(p => pass(p, "all"));
  console.log("## The same forty after each change\n");
  console.log("Each cell gives the result, then blocks/instructions. A yes requires every arm to pass.\n");
  header("Row", "Method", ...labels);
  for (const [i, r] of runs[0].entries()) {
    const cells = runs.map(rows => {
      sameTrial(r, rows[i]);
      return cause(rows[i]) + " " + size(rows[i]);
    });
    row(i < 10 ? "C" + (i + 1) : i - 9, tick(r.name), ...cells);
  }
  console.log();
  header("Pass", "Controls", "Old draw", "Gained", "Lost", "Larger", "Smaller", "Total instructions");
  for (const [i, rows] of runs.entries()) {
    const previous = runs[Math.max(0, i - 1)];
    const changes = (test: (a: Trial, b: Trial) => boolean) =>
      rows.filter((r, j) => test(previous[j], r));
    const ranks = (rs: Trial[]) => rs.map(r => r.index < 10 ? "C" + (r.index + 1) : r.index - 9).join(", ") || "–";
    row(labels[i], rows.slice(0, 10).filter(r => !r.first).length, rows.slice(10).filter(r => !r.first).length,
      ranks(changes((a, b) => !!a.first && !b.first)), ranks(changes((a, b) => !a.first && !!b.first)),
      changes((a, b) => a.instructions < b.instructions).length,
      changes((a, b) => a.instructions > b.instructions).length,
      rows.reduce((s, r) => s + (r.instructions ?? 0), 0));
  }
  console.log("\nSizes include failed graphs. Larger and smaller count changes in instructions.\n");
  header("Pass", "Old rank", "First stop");
  for (const [i, rows] of runs.entries())
    for (const r of rows) if (r.first) row(labels[i], r.index < 10 ? "C" + (r.index + 1) : r.index - 9, tick(r.first));
  console.log();
}
if (fresh) {
  const rows = pass("numeric", "fresh");
  console.log("## Thirty new methods\n");
  console.log(rows.filter(r => !r.first).length + " melted. " + rows.filter(half).length +
    " melted and returned on at least four of eight inputs.\n");
  header("Rank", "Method", "Melted", "Both", "Returns", "Throws", "Unfinished", "Blocks/instructions", "First stop");
  for (const r of rows) {
    const n = returns(r), t = r.ending?.throw ?? 0;
    row(r.index - 39, tick(r.name), r.first ? "no" : "yes", half(r) ? "yes" : "no",
      r.kinds ? n : "–", r.kinds ? t : "–", r.kinds ? r.count - n - t : "–", size(r),
      r.first ? tick(r.first) : "–");
  }
}
