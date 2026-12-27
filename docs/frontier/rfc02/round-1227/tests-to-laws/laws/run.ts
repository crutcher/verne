// The Julia programs parse Julia and run Base. The driver chooses candidates,
// makes new calls from the test rows and records all answers in scratch space.
import { strict as assert } from "node:assert";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { absorbers, infer, parse, type Row, type Law } from "./infer";
import { check, verify, type Miss } from "./check";
import { contrast } from "./export";
import { powers } from "./powers";

const {HOME, EVAL_WORK} = process.env;
assert(EVAL_WORK, "Set EVAL_WORK to a scratch directory");
mkdirSync(EVAL_WORK, {recursive: true});
const work = mkdtempSync(resolve(EVAL_WORK, "laws-"));
const src = process.env.JULIA_SRC || "/opt/src/julia-1.14.0-rc1";
const julia = process.env.JULIA || HOME+"/.local/opt/julia-1.14.0-rc1/bin/julia";
console.log("Evidence in", work);

function challenge(laws: Law[]) {
  const input = laws.map(l => [l.op,l.fixed,l.side,l.result].join("\t")).join("\n")+"\n";
  const data = run("challenge",[],input).trim().split("\n").map(s => s.split("\t"));
  assert.equal(data.length,laws.length*5);
  const misses: Miss[] = [];
  const kept = laws.filter((law, i) => {
    const trials = data.filter(r => +r[0] === i+1);
    assert.equal(trials.length,5);
    const miss = trials.find(r => r[6] !== "true");
    if (!miss) return true;
    const [,op,a,b,y,actual] = miss;
    misses.push({law, a: BigInt(a), b: BigInt(b), expected: BigInt(y), got: BigInt(actual)});
    console.log("Refuted lines",law.lines.join(","),op+"("+a+","+b+")", "expected",y,"got",actual);
    return false;
  });
  return {laws: kept, misses};
}

function run(file: string, args: string[], input = "") {
  const env = {...process.env, OPENBLAS_NUM_THREADS:"1", TMPDIR:work};
  const p = Bun.spawnSync(["timeout","-k","2","110",julia,"-O1","--startup-file=no","--threads=1",
    "-C","x86-64",import.meta.dir+"/"+file+".jl", ...args], {env, stdin: Buffer.from(input)});
  writeFileSync(work+"/"+file+".tsv", p.stdout);
  if (!p.success) throw Error(file+" exit "+p.exitCode+"\n"+p.stderr.toString().slice(-1600));
  return p.stdout.toString();
}

function triples(rows: Row[], laws: Law[]) {
  const calls: string[] = [];
  for (const {op,fixed} of absorbers(laws)) {
    for (const r of rows.filter(r => r.op === op)) {
      calls.push([op, fixed, r.width, r.line, ...r.args].join("\t"));
    }
  }
  assert(calls.length > 0);
  const input = calls.join("\n")+"\n";
  writeFileSync(work+"/calls.tsv", input);
  const data = run("triples", [], input).trim().split("\n").map(s => s.split("\t"));
  const seeds = data.filter(r => r[0] === "seed");
  assert.equal(seeds.length, calls.length);
  for (const {op,fixed} of absorbers(laws)) {
    const cases = seeds.filter(r => r[1] === op);
    const fail = cases.filter(r => r[6] === "OverflowError");
    for (const [,,t,line,a,b,left,middle,right] of cases) {
      const r = rows.find(r => "Int"+r.width === t && r.line === Number(line))!;
      assert(r.op === op && String(r.args[0]) === a && String(r.args[1]) === b);
      assert.equal(left, r.out === "OverflowError" ? r.out : String(fixed));
      assert.equal(middle, String(fixed));
      assert.equal(right, String(fixed));
    }
    console.log(op, "front failures", fail.length, "/", cases.length, "middle/end 0 each",
      "Int64 lines", fail.filter(r => r[2] === "Int64").map(r => r[3]).join(","));
    const grid = data.filter(r => r[0] === "grid" && r[1] === op);
    assert.equal(grid.length,1);
    console.log(grid[0].join(" "));
    const mix = data.filter(r => r[0] === "mix" && r[1] === op);
    assert.equal(mix.length,150);
    // Check the observed pattern as a regression. A disagreement here
    // is a new observation, independent of the binary image proofs.
    for (const [,,s,t,b,order,result] of mix) {
      const unsigned = Number(s.slice(4)), signed = Number(t.slice(3));
      const min = BigInt(b) === -(1n << BigInt(signed-1));
      const throws = min && (unsigned === signed ||
        (op === "lcm" && order === "1" && unsigned > signed));
      assert.equal(result, throws ? "InexactError" : "ok", [op,s,t,b,order].join(" "));
    }
    console.log(op, "mixed failures", mix.filter(r => r[6] !== "ok").length, "/", mix.length);
  }
}

const args = process.argv.slice(2);
assert(args.every(s => ["--export","--cold","--julia-only"].includes(s)));
const cold = args.includes("--cold");
const skip = args.includes("--julia-only");
assert(!skip || (!cold && !args.includes("--export")));
const source = src+"/test/intfuncs.jl";
const rows = parse(run("seeds", [source]));
for (const w of [8,16,32,64,128]) {
  assert.equal(new Set(rows.filter(r => r.width === w).map(r => r.line)).size,61);
}
console.log(rows.length,"replayed pairs at five widths");
const {laws, misses} = challenge(infer(rows));
console.log(laws.length,"survivors and",misses.length,"counterexamples");
const cwd = skip ? undefined : check(work, laws, misses, cold);
triples(rows, laws);
powers(run("powers",[source]));
if (cwd) {
  verify(cwd, "Square", readFileSync(import.meta.dir+"/Square.antt","utf8"), cold);
  if (args.includes("--export")) contrast(work, cwd, rows, laws, cold);
}
