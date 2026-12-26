// Use a fresh directory for each sample, since the examples can write files.
import { readdirSync, readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { join, resolve } from "node:path";
import { sample } from "./sample";
import { flags, julia, root, here } from "./project";
import type { Input, Answer } from "./claims";

export function corpus(): (Input & {name:string})[] {
  const run = join(root,"tests/conformance/run");
  const files = readdirSync(run).filter(f=>f.endsWith(".jl")).sort().map((file,i)=>({
    id:"C"+String(i+1).padStart(3,"0"), name:file, src:readFileSync(join(run,file)), fuel:12000,
  }));
  const docs = sample(julia).map(g=>({
    id:g.id,name:g.name,src:g.inputs.map(s=>Buffer.from(s)),fuel:12000,
  }));
  return [...files,...docs];
}

export function reference(dir:string, src:Buffer | Buffer[]): Answer {
  const cwd=mkdtempSync(join(dir,"rc1-")), docs=Array.isArray(src), path=join(cwd,"program.jl");
  const data=Array.isArray(src)?Buffer.concat(src.flatMap(s=>[s,Buffer.from("\n\x01\n")])):src;
  writeFileSync(path,data);
  const args=[...flags,...(docs?[resolve(here,"../yardstick/show_inputs.jl")]:[]),path];
  const p=Bun.spawnSync(["nice","-n","19","timeout","60",...args],{cwd,stdin:"ignore"});
  if (p.exitCode === 124 || p.signalCode || p.error) throw Error("rc1 did not finish normally in "+cwd);
  return {status:p.exitCode,out:[...p.stdout],err:[...p.stderr]};
}

// Some rc1 reports omit the exception's type. For these corpus files only,
// catch it in a second run. Require the original stdout and no earlier stderr.
export function withException(dir:string, x:Input, a:Answer):Answer {
  if (Array.isArray(x.src) || a.status!==1 || !Buffer.from(a.err).toString().startsWith("ERROR: LoadError: ")) return a;
  const cwd=mkdtempSync(join(dir,"catch-")), path=join(cwd,"program.jl");
  writeFileSync(path,x.src);
  const probe=`try
    Base.include(Main, ARGS[1])
  catch err
    while err isa LoadError
      err = err.error
    end
    println(stderr, nameof(typeof(err)))
  end`;
  const r=Bun.spawnSync(["nice","-n","19","timeout","60",...flags,"-e",probe,path],{cwd,stdin:"ignore"});
  const caught=r.stderr.toString().match(/^([A-Za-z_][A-Za-z0-9_]*)\n$/)?.[1];
  if (r.exitCode!==0 || !caught || !r.stdout.equals(Buffer.from(a.out))) return a;
  writeFileSync(join(dir,x.id+".type"),caught);
  return {...a,caught};
}
