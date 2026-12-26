// Generate a single file per trial. Every stage runs in the same Verne process.
import { appendFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { mark, measure } from "./measure";

const names = ["Int", "Bool", "Float64", "UInt8", "Char", "String", "Integer", "Real"];
function method(i: number) {
  // Five slots give 32,768 different signatures. The probe calls a unary fallback.
  const args = Array.from("abcde", (x, j) => x + "::" + names[(i >> (3 * j)) & 7]);
  return "h(" + args.join(",") + ") = a";
}
const rows = {
  functions: (i: number) => "f" + i + "(x) = x",
  methods: method,
  types: (i: number) => "abstract type T" + i + " end",
  constants: (i: number) => "const C" + i + " = 42",
};
const loops = {
  control: "i", call: "h(i)", local: "fun(i)", read: "LastValue", isa: "test(i, ty)", ordinary: "h(i)",
};
const stages = ["parsed", "defined", "ready", ...Object.keys(loops)];
function program(kind: keyof typeof rows, n: number) {
  const defs = Array.from({length: n}, (_, i) => rows[kind](i));
  const body = Object.entries(loops).map(([key, expr]) => {
    const plain = key === "ordinary";
    return `i = 0
    while ${plain ? "i < n" : "lt(i, n)"}
        i = ${plain ? "i + 1" : "add(i, 1)"}
        v${key} = ${expr}
    end
    ${mark}`;
  });
  const vars = Object.keys(loops).map(k => "v" + k);
  return [mark, ...defs, mark, "h(x) = x", "const LastValue = 42",
    "function go(n, fun, lt, add, test, ty)",
    ...vars.map(v => v + " = 0"), mark, ...body, ...vars.map(v => "println(" + v + ")"),
    "end", "go(1000, h, <, +, isa, Int)", ""].join("\n");
}

const work = process.env.EVAL_WORK!;
const verne = process.env.VERNE!;
const median = (xs: number[]) => xs.slice().sort((a,b) => a-b)[Math.floor(xs.length/2)];
const round = (n: number) => n.toFixed(2);
if (!work) throw Error("Set EVAL_WORK to a scratch directory.");
mkdirSync(work, {recursive:true});
const path = join(work, "growth.jl");
writeFileSync(path, Array.from({length:2000}, (_,i) => rows.functions(i+1)).join("\n") + "\nprintln(f2000(2000))\n");
const gate = Bun.spawnSync([verne, path]);
if (gate.exitCode !== 0 || gate.stdout.toString() !== "2000\n") throw Error("Failed at 2,000 functions");
console.log("gate passed");
const raw = join(work, "growth.jsonl");
writeFileSync(raw, "");
console.log(["kind", "N", "load1 range", ...stages, "RSS parsed KiB", "RSS defined KiB", "RSS ready KiB", "max RSS use KiB", "peak defined KiB", "peak use KiB"].join("\t"));
for (const n of [0,200,2000,20000]) {
  for (const kind of Object.keys(rows) as (keyof typeof rows)[]) {
    if (n === 0 && kind !== "functions") continue;
    writeFileSync(path, program(kind,n));
    const runs = [];
    const loads = [];
    for (let i=0; i<5; i++) {
      const run = await measure(verne, path, stages, "1000\n1000\n1000\n42\ntrue\n1000\n");
      appendFileSync(raw, JSON.stringify({kind,n,...run}) + "\n");
      const d = run.data;
      loads.push(run.startLoad, ...Object.values(d).map(x => x.load));
      runs.push([...stages.map((s,j) => d[s].ms - (j ? d[stages[j-1]].ms : 0)),
        d.parsed.rss,d.defined.rss,d.ready.rss, Math.max(...Object.keys(loops).map(s => d[s].rss)), d.defined.peak,d.ordinary.peak]);
    }
    const medians = runs[0].map((_,j) => median(runs.map(row => row[j])));
    console.log([n ? kind : "empty",n,Math.min(...loads)+"–"+Math.max(...loads),...medians.map(round)].join("\t"));
  }
}
