// Time the real source front end and a supported set of definitions separately.
import { appendFileSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mark, measure } from "./measure";

const base = process.env.BASE_SRC!;
const work = process.env.EVAL_WORK!;
const verne = process.env.VERNE!;
const path = join(work, "startup.jl");
const files = readdirSync(base, {recursive:true, encoding:"utf8"}).filter(x => x.endsWith(".jl")).sort();
const raw = join(work,"startup.jsonl");
writeFileSync(raw, "");
const median = (ns: number[]) => ns.slice().sort((a,b) => a-b)[2];
const loads: number[] = [];
function report(name: string, ns: number[]) {
  console.log(name, median(ns).toFixed(2), "load1", Math.min(...loads), "to", Math.max(...loads));
}

const totals = [];
for (let i=0; i<5; i++) {
  let total = 0;
  for (const file of files) {
    writeFileSync(path, mark + "\n" + readFileSync(join(base,file), "utf8"));
    const run = await measure(verne, path, ["parsed"]);
    loads.push(run.startLoad, run.data.parsed.load);
    appendFileSync(raw, JSON.stringify({i,file,...run}) + "\n");
    total += run.data.parsed.ms;
  }
  totals.push(total);
}
report(files.length + " files through first write, CPU ms", totals);
loads.length = 0;

// Keep the first 33 typed methods together. Each inserts a fresh function type
// and its tuple. Signatures 0 and 32 therefore have the same handle modulo 64.
const defs = [];
for (let i=0; i<6000; i++) defs.push(`f${i}(x::Int) = x`);
for (let i=0; i<6000; i++) defs.push(`f${i}(x::Bool) = x`);
for (let i=0; i<5000; i++) defs.push(`f${i}(x::Float64) = x`);
for (let i=0; i<1000; i++) defs.push(`abstract type T${i} end`);
for (let i=0; i<16000; i++) defs.push(`const C${i} = 42`);

function alternate(second: string) {
  return `i = 0
    while lt(i, 500)
        i = add(i, 1)
        s = a(i)
        s = ${second}(s)
    end
    ${mark}`;
}

writeFileSync(path, [mark, ...defs, mark, "1\n".repeat(1000), mark,
  "function exercise(a, b, c, lt, add)", "s = 0", mark,
  alternate("b"), "v = s", alternate("c"), "println(v)", "println(s)",
  "end", "exercise(f0, f31, f32, <, +)", ""].join("\n"));
const stages = ["parsed","defined","literals","ready","separate","collision"];
const runs = [];
for (let i=0; i<5; i++) {
  const run = await measure(verne, path, stages, "500\n500\n");
  appendFileSync(raw, JSON.stringify({i,...run}) + "\n");
  const d = run.data;
  loads.push(run.startLoad, ...Object.values(d).map(x => x.load));
  runs.push([...stages.map((s,j) => d[s].ms - (j ? d[stages[j-1]].ms : 0)), d.defined.rss]);
}
[...stages, "RSS KiB after definitions"].forEach((s,j) => report(s, runs.map(row => row[j])));
