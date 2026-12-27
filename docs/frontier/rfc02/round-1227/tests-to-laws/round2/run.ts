// The frame and the draw are independent of installed source and of outcomes.
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const seed = "8ef9c17df2a35c22a9987fb6bfb5176eb5f906b2";
const frame = {
  choose: ["something", "coalesce"],
  scalar: ["+", "*", "min", "max", "&", "|", "xor"],
  sets: ["intersect", "union", "setdiff"],
  paths: ["abspath", "normpath", "joinpath"],
  dates: ["Date", "DateTime", "Time"],
  apply: ["map", "broadcast", "Iterators.map", "mapreduce", "foreach", "replace"],
  scan: ["any", "all", "minimum", "maximum", "extrema"],
  fold: ["reduce", "foldl", "foldr", "sum", "prod"],
};
const rank = (s: string) => createHash("sha256").update(seed+"/"+s).digest("hex");
const draw = Object.entries(frame).map(([group, pool]) => {
  const sorted = [...pool].sort((a,b) => rank(a) < rank(b) ? -1 : 1);
  const n = Math.ceil(3*sorted.length/4);
  console.log(group, n+"/"+pool.length, sorted.slice(0,n).join(" "));
  return [group, ...sorted.slice(0,n)];
});
if (process.argv.includes("--draw")) process.exit(0);
const {HOME,EVAL_WORK} = process.env;
assert(EVAL_WORK);
mkdirSync(EVAL_WORK,{recursive:true});
const work = mkdtempSync(resolve(EVAL_WORK,"paired-"));
console.log("Data", work);
const julia = process.env.JULIA || HOME+"/.local/opt/julia-1.14.0-rc1/bin/julia";
for (const [group,...names] of draw) {
  const child = Bun.spawnSync(["timeout","-k","2","95",julia,"-O1","--startup-file=no",
    "--threads=1","-C","x86-64",import.meta.dir+"/probe.jl",group,...names],
    {env:{...process.env,TMPDIR:work,OPENBLAS_NUM_THREADS:"1"}});
  const rows = child.stdout.toString();
  writeFileSync(work+"/"+group+".tsv",rows);
  writeFileSync(work+"/"+group+".log",child.stderr);
  if (!child.success) throw Error(group+" exit "+child.exitCode+"\n"+child.stderr.toString().slice(-1200));
  for (const name of names) {
    const data = rows.trim().split("\n").map(s => s.split("\t")).filter(r => r[1]===name);
    const trials = data.filter(r => r[0]==="trial");
    const count = (arm:string) => trials.filter(r=>r[5]===arm).length;
    assert.equal(count("throw"),count("pass"));
    console.log(name,"seeds",data.filter(r=>r[0]==="seed").length,"pairs",data.filter(r=>r[0]==="match").length,
      "insertions/arm",count("throw"),"leads",...["throw","pass"].map(a =>
        trials.filter(r=>r[5]===a && r[8]!=="yes").length));
  }
}
