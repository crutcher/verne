// Generates module graphs, asks the AnTT definition for every answer first, then asks Julia.
// A manifest binds the scripts and predictions to the inputs before Julia runs.
//
//   EVAL_WORK=DIR JULIA=/path/to/julia bun graphs.ts predict|compare|summary LABEL FIRST COUNT
//
// The fresh set is `holdout 10000 5000`; the set the definition was repaired on is `v6 0 10000`.
// DEPWARN=error runs compare under rc1's --depwarn=error, where an older age doesn't see a later
// constant; the definition copies the default, so differences are expected there.
// Julia must be 1.14.0-rc1. RATTLE and ANTT are read by project.ts.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { graph, render, type Graph } from "./graph";
import { antt, julia, writeProject } from "./project";

const root = import.meta.dir;
const scratch = process.env.EVAL_WORK;
if (!scratch) throw Error("Set EVAL_WORK first");
const [phase, label = "pilot", first = "0", count = "40"] = Bun.argv.slice(2);
if (!/^[a-z0-9-]+$/.test(label)) throw Error("Bad experiment label");
const work = join(scratch,"graphs",label);
const write = (f: string, s: string) => writeFileSync(join(work,f),s);
const read = (f: string) => readFileSync(join(work,f),"utf8");
const inputs = ["src/Bindings.antt","src/Observe.antt","graph.ts","GraphProbe.jl","graphs.ts","project.ts"];
const versions = inputs.map(f => readFileSync(join(root,f),"utf8"));
function command(args: string[], limit = 100) {
  const r = Bun.spawnSync(["timeout",String(limit),...args], {
    cwd:work, stdout:"pipe", stderr:"pipe",
    env:{...process.env,OPENBLAS_NUM_THREADS:"1",JULIA_NUM_GC_THREADS:"1"},
  });
  const err = r.stderr.toString(), out = r.stdout.toString();
  if (r.exitCode !== 0) throw Error(args[0] + " stopped (" + r.exitCode + ") " +
    err.slice(0,1800) + " " + out.slice(-200));
  return out;
}

const header = `from Prim.Native.Nat use ℕ
from std.Bool use true, false
from std.List use List, [], ◌∷◌
from naming.Bindings use letConst, letGlobal, write, useAll, take, flag, probe
from naming.Observe use batch, initial

results : List (List ℕ)
results = [
`;

// Accept only completely reduced lists. The output lengths are checked again
// against the query plans. No partial scores for crashes or truncated output.
export function predict(rows: Graph[], tag: string): string[] {
  const jobs = rows.map(render);
  const source = header + jobs.map(c => "  "+c.term).join(",\n") + "\n]\n";
  write("src/Lib.antt",source);
  write("batches/"+tag+".antt",source);
  const out = command([antt,"nf","-j","1","--process-memory","3GiB","src/Lib.antt","results"]);
  write("batches/"+tag+".nf",out);
  const results = out.replace(/\s+/g,"").split(")∷");
  if (results.pop() !== "[]" || results.length !== rows.length) throw Error("Bad batch at "+tag);
  return results.map((row,i) => {
    if (!/^\((\d+∷)+\[\]$/.test(row)) throw Error("Bad normal form "+row.slice(-100));
    const nums = row.slice(1,-2).replaceAll("∷","\n");
    if (nums.split("\n").length !== jobs[i].width+1) throw Error("Wrong width");
    return nums;
  });
}

const runner = `VERSION == v"1.14.0-rc1" || error(VERSION)
for file in ARGS
    println(file)
    flush(stdout)
    m = Module(:Trial)
    Core.set_edition(m, Base.LATEST_EDITION)
    redirect_stdio(stderr=file * ".err", stdout=file * ".out") do
        Base.include(m, abspath(file))
    end
end
`;
const strict = process.env.DEPWARN === "error" ? ["--depwarn=error"] : [];
export function compare(files: string[]) {
  while (files.length) {
    const r = Bun.spawnSync(["timeout","90",julia,"-O1","--startup-file=no","--threads=1",...strict,"-L",
      join(root,"GraphProbe.jl"),"run.jl",...files], {cwd:work,stdout:"pipe",stderr:"pipe",
      env:{...process.env,OPENBLAS_NUM_THREADS:"1",JULIA_NUM_GC_THREADS:"1"}});
    const visited = r.stdout.toString().trim().split("\n");
    if (!visited.length || visited.some((f,i) => files[i] !== f)) throw Error("Unexpected rc1 progress");
    const err = r.stderr.toString();
    if (r.exitCode !== 0 && !err.includes("StackOverflowError")) throw Error("rc1 stopped "+r.exitCode+" "+err.slice(0,1600));
    if (r.exitCode === 0 && visited.length !== files.length) throw Error("Truncated batch");
    visited.forEach((f,i) => write(f+".exit",r.exitCode === 0 || i+1<visited.length ? "ok" : err));
    files = files.slice(visited.length);
  }
}
const fields = ["value","defined","owner","public","exported","names","all","imported","usings","allFlags"];
const body = (index:number) => "cases/"+String(index).padStart(5,"0");
const ids = Array.from({length:Number(count)},(_,i) => Number(first)+i);
if (!ids.length || ids.some(i => !Number.isSafeInteger(i) || i<0)) throw Error("Invalid range");
const cases = ids.map(graph);
const plans = cases.map(render);
const manifest = (predictions: string[]) => JSON.stringify({versions,ids,plans,predictions,runner});
if (new Set(plans.map(c => c.source)).size !== ids.length) throw Error("Duplicate program");

function summary() {
  const log = ["id\tmoduleCount\tedits\treads\twarnings\twrongFields"];
  const diff = ["id\toperationOrQuery\tfield\tprediction\trc1"];
  const errors = new Map<string,number>();
  let warnings=0, wrong=0, reads=0, ops=0;
  for (const [i,g] of cases.entries()) {
    const id = ids[i], file=body(id);
    const pred = read(file+".pred"), actual = read(file+".jl.out");
    if (read(file+".jl.exit") !== "ok") {
      wrong++;
      const action = actual.trim().split("\n").filter(Boolean).length + 1;
      log.push([id,g.size,0,0,0,"stopped"].join("\t"));
      diff.push([id,action,"stopped","finish","StackOverflowError"].join("\t"));
      errors.set("stopped",(errors.get("stopped")??0)+1);
      continue;
    }
    if (!/^(\d+\n)+$/.test(actual) || actual.split("\n").length !== plans[i].width+1)
      throw Error("Bad rc1 output at "+id);
    const w = read(file+".jl.err").match(/^WARNING:/gm)?.length ?? 0;
    warnings += w;
    reads += g.queries.length;
    ops += g.events.length;
    let differences=0;
    if (actual !== pred) {
      wrong++;
      const expect = pred.trim().split("\n");
      actual.trim().split("\n").forEach((v,k) => {
        if (v === expect[k]) return;
        const j=k-g.events.length, field=j<0 ? "status" : fields[j%10];
        const at = j<0 ? (k+1)+" "+g.events[k].term : g.queries[Math.floor(j/10)].join(",");
        diff.push([id,at,field,expect[k],v].join("\t"));
        errors.set(field,(errors.get(field)??0)+1);
        differences++;
      });
    }
    log.push([id,g.size,g.events.length,g.queries.length,w,differences].join("\t"));
  }
  write("results.tsv",log.join("\n")+"\n");
  write("diff.tsv",diff.join("\n")+"\n");
  console.log({scripts:ids.length,matched:ids.length-wrong,reads,ops,warnings,fields:Object.fromEntries(errors)});
}

if (import.meta.main) {
  if (phase === "predict") {
    for (const dir of ["cases","src","batches"]) mkdirSync(join(work,dir),{recursive:true});
    write("manifest.json","pending");
    write("comparison","pending");
    writeProject(work);
    write("run.jl",runner);
    const predictions:string[] = [];
    for (let i=0; i<ids.length; i+=16) {
      const rows=predict(cases.slice(i,i+16),String(ids[i]));
      rows.forEach((out,j) => {
        write(body(ids[i+j])+".jl",plans[i+j].source);
        write(body(ids[i+j])+".pred",out);
        predictions.push(out);
      });
    }
    write("manifest.json",manifest(predictions));
    console.log("AnTT predicted",ids.length,"programs,",plans.reduce((n,p) => n+p.width,0),"fields");
  } else {
    const predictions = ids.map(id => read(body(id)+".pred"));
    if (read("manifest.json") !== manifest(predictions) || read("run.jl") !== runner ||
        !ids.every((id,i) => read(body(id)+".jl") === plans[i].source))
      throw Error("Inputs changed. Predict the full range again first.");
    if (phase === "compare") {
      write("comparison","pending");
      for (let i=0; i<ids.length; i+=100) compare(ids.slice(i,i+100).map(id => body(id)+".jl"));
      write("comparison","complete");
    } else if (phase !== "summary") throw Error("Use predict, compare or summary");
    if (read("comparison")!=="complete") throw Error("Compare the entire prediction run before summarizing");
    summary();
  }
}
