// All large terms, graphs and standalone AnTT projects live in scratch.
// The caller supplies a fresh directory as EVAL_WORK.
import { cpSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { methods } from "./examples";
import { widen } from "./widen";

const work = process.env.EVAL_WORK!;
const here = import.meta.dir;
const base = resolve(here,"..");
const proof = work+"/melt-proof";
const antt = process.env.ANTT!;
const limits = ["-j","2","--process-memory","8GiB"];

function run(cwd:string, log:string, args:string[], to?:string) {
  const start = performance.now();
  const p = Bun.spawnSync(["timeout","540",...args], {cwd,env:{...process.env},maxBuffer:128<<20});
  writeFileSync(work+"/"+log+".log",p.stderr);
  if (!p.success) {
    console.error(p.stderr.toString().slice(-2400));
    throw Error(log+" failed, see "+work+"/"+log+".log");
  }
  if (to) writeFileSync(to,p.stdout);
  console.log(log,((performance.now()-start)/1000).toFixed(2)+"s");
  return to ? "" : p.stdout.toString().trim();
}

export function prepare() {
  if (!work || !antt || !process.env.RATTLE) throw Error("Set EVAL_WORK, ANTT and RATTLE");
  for (const folder of ["melt","melt-proof","one-evaluator","stackless/basis","definition/src","unknown-inputs/src"])
    cpSync(base+"/"+folder, work+"/"+folder, {recursive:true});
  for (const file of ["melt/prepare.ts","one-evaluator/gen/stage.ts"]) {
    const path = work+"/"+file;
    writeFileSync(path, readFileSync(path,"utf8").replaceAll('"4GiB"', '"8GiB"'));
  }
  run(proof,"library",["bun","check.ts"]);
  copyFileSync(work+"/melt-proof-stage/julia/antt-project.json", work+"/definition/antt-project.json");
  const starts = run(work,"entries",["bun","melt/prepare.ts"]);
  process.env.STARTS = starts;
  writeFileSync(work+"/path", starts);
  const dir = resolve(starts,"../..");
  process.env.TERM_DIR = dir+"/work";
  for (const [mod,name] of [["Finish","step"],["Finish","see"],["Writing","code"]])
    run(dir,name,[antt,"nf",...limits,"--shared","--whole","src/"+mod+".antt",name],dir+"/work/"+name);
  const watched = run(proof,"watch",["bun","watch.ts"]);
  process.env.WATCHED = watched;
  process.env.OWN = dir+"/src";
  run(proof,"julia",["bun","julia.ts"]);
  delete process.env.OWN;
  process.env.TERM_DIR = watched;
  process.env.TOP = "1";
  process.env.PATHS = "1";
  widen(proof+"/emit.ts");
  for (const [method,key] of methods)
    run(proof,key,["bun","checker/input.ts",method],work+"/"+key+".wire");
}

export function project() {
  const last=work+"/melt-proof-julia/last";
  const file=last+"/antt-project.json";
  const cfg=JSON.parse(readFileSync(file,"utf8"));
  const compiler=work+"/compiler";
  mkdirSync(compiler,{recursive:true});
  cpSync(here+"/src",compiler+"/src",{recursive:true});
  writeFileSync(compiler+"/antt-project.json",JSON.stringify({...cfg,name:"compiler"}));
  cfg.mounts.compiler=compiler;
  writeFileSync(file,JSON.stringify(cfg));
  for (const module of ["Join","Image"]) copyFileSync(here+"/"+module+".antt",last+"/src/"+module+".antt");
  writeFileSync(last+"/src/Lib.antt",
    ["Host","Term","Julia","Join","Image"].map(m=>"pub mod "+m+"\n").join(""));
  return last;
}

export function check(last:string) {
  run(last,"images",[antt,"check",...limits,"src"]);
}
if (import.meta.main) prepare();
