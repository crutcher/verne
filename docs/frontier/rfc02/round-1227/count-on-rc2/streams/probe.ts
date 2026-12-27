// Run Julia's own thunks before using any image or evaluator. Deserializing a
// single block suffices for these inputs, which have no imported setup.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync, openSync, closeSync } from "node:fs";
import { resolve } from "node:path";

const work = process.env.EVAL_WORK!;
const cwd = work + "/streams", yard = resolve("docs/frontier/rfc02/yardstick");
mkdirSync(cwd+"/depot",{recursive:true});
const binary = process.env.RC2 ?? process.env.HOME+"/.local/opt/julia-1.14.0-rc2/bin/julia";
const env = {...process.env,TMPDIR:cwd,JULIA_DEPOT_PATH:cwd+"/depot:",OPENBLAS_NUM_THREADS:"1"};
function julia(args:string[],file=false) {
  const fd = file ? openSync(cwd+"/captured","w") : undefined;
  const p = Bun.spawnSync([binary,"-O1","--startup-file=no","--threads=1","-C","x86-64",...args],
    {env,cwd,stdout:fd??"pipe",stderr:"pipe",stdin:"ignore",timeout:30000});
  if (fd!==undefined) closeSync(fd);
  const out = file ? readFileSync(cwd+"/captured","utf8") : p.stdout.toString();
  const err = p.stderr.toString();
  assert(!p.signalCode);
  return {out,err,status:p.exitCode};
}

const replay = `
module Export
    script_inputs(s,p) = s.deserialize(p)
end
include(only(ARGS))
Base.invokelatest(t001)
`;
const examples = {
  warning:"x=0\nwhile false; x=1; end",
  unassigned:"x=0\nfor i in 1; x=x; end",
  macro:["macro m() print(1) end;", "@m"].join("\n\x01\n")+"\n\x01\n",
};
for (const [name,code] of Object.entries(examples)) {
  const isDoc = name==="macro";
  const source = cwd+"/"+name+".in", data = cwd+"/"+name+".jls", script = cwd+"/"+name+".jl";
  writeFileSync(source,isDoc ? code : code+"\n");
  const direct = julia([...(isDoc ? [yard+"/show_inputs.jl"] : []),source]);
  const lower = julia([yard+"/lower.jl",...(isDoc ? ["--docs"] : []),source,data]);
  assert.equal(lower.status,0,lower.err);
  const wrapper = readFileSync(yard+"/wrapped.jl","utf8")
    .replace("@PATH@",JSON.stringify(data)).replace("@DOCS@",String(isDoc));
  writeFileSync(script,wrapper);
  const wrapped = julia(["-e",replay,script]);
  const counts = [direct,lower,wrapped].map(x=> (x.err.match(/Warning: Assignment to/g)??[]).length);
  console.log(name, JSON.stringify({warnings:counts,outputs:[direct.out,lower.out,wrapped.out],
    statuses:[direct.status,lower.status,wrapped.status]}));
  if (isDoc) {
    assert.equal(direct.out,"1");
    assert.equal(lower.out,"11");
    assert.equal(wrapped.out,"",wrapped.err);
  } else {
    assert.deepEqual(counts,[1,1,0]);
  }
  assert.equal(wrapped.status,direct.status,wrapped.err);
  if (name==="unassigned") {
    assert(direct.err.includes("UndefVarError"));
    assert(wrapped.err.includes("UndefVarError"));
  }
}
const original = existsSync(work+"/in/D0193.in") ? work : (process.env.YARD ?? process.env.HOME+"/src/crutcher/verne-yardstick/corrected");
const task = cwd+"/task.jl";
writeFileSync(task,"t = @async print(1)\nyield()\nprint(istaskdone(t))\n");
const channel = cwd+"/writer.in";
writeFileSync(channel,["c=Channel();", "schedule(Task(()->put!(c,1)))", "isready(c)"].join("\n\x01\n")+"\n\x01\n");
for (const [name,args] of [
  ["task",[task]],
  ["D0193",[yard+"/show_inputs.jl",original+"/in/D0193.in"]],
  ["writer",[yard+"/show_inputs.jl",channel]],
  ["D0203",[yard+"/show_inputs.jl",original+"/in/D0203.in"]],
] as const) {
  const file = julia([...args],true), pipe = julia([...args]);
  assert.equal(file.status,0,file.err);
  assert.equal(pipe.status,0,pipe.err);
  console.log(name,JSON.stringify({file:file.out,pipe:pipe.out}));
}

// Each input is lowered once and evaluated as source once. Separate the
// writes of those two calls, including the writes of ordinary runtime code.
const phases = julia(["-e",`
x = 0
macro m() print(1) end
for src in ["@m", "while false; x=1; end", "print(2)"]
    expr = Meta.parse(src)
    for f in (Meta.lower,Core.eval)
        print(stdout, nameof(f), "(")
        print(stderr, nameof(f), "(")
        f(Main,expr)
        println(stdout, ")")
        println(stderr, ")")
    end
end
`]);
assert.equal(phases.status,0,phases.err);
console.log("phases",JSON.stringify({out:phases.out,err:phases.err.replace(/┌ Warning:[^\n]+\n└ @ [^\n]+\n/,"warning")}));

// Saved wrappers are optional. These five do not require any setup imports.
if (process.argv.includes("--saved")) {
  for (const id of ["C142","C144","C188","DM077","D0193"]) {
    const dir=work+"/jobs/"+id;
    const answer=JSON.parse(readFileSync(dir+"/answer.json","utf8"));
    const args=["-e",replay,dir+"/lowered/"+id+".jl"];
    const viaFile=julia(args,true);
    const thrown=id==="C188";
    assert.equal(viaFile.status,thrown ? 1 : 0,viaFile.err);
    if (thrown) {
      assert.equal(answer.type,"UndefVarError");
      const start=viaFile.err.lastIndexOf("ERROR: UndefVarError:");
      assert(start>=0,viaFile.err);
      viaFile.err=viaFile.err.slice(0,start);
    }
    assert.equal(viaFile.out,Buffer.from(answer.out,"base64").toString());
    assert.equal(viaFile.err,Buffer.from(answer.err,"base64").toString());
    console.log(id,"file replay agrees with saved evaluator");
    if (id==="D0193") console.log(id,"native wrapper with pipe",JSON.stringify(julia(args).out));
  }
}
