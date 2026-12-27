// Alter the lowering helper in a disposable copy only. Use Julia for replay.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { work, corpus } from "./corpus";
import { file,sha } from "./draw";

const d = work+"/frozen";
const yard = resolve("docs/frontier/rfc02/yardstick");
const rc2 = process.env.RC2 ?? process.env.HOME+"/.local/opt/julia-1.14.0-rc2/bin/julia";
const env = {...process.env,JULIA_DEPOT_PATH:work+"/depot:",OPENBLAS_NUM_THREADS:"1",TMPDIR:d};
mkdirSync(d,{recursive:true});
const jl = (args:string[]) => Bun.spawnSync([rc2,"-O1","--startup-file=no","--threads=1","-C","x86-64",...args],
  {cwd:d,env,timeout:90000,stdin:"ignore",stdout:"pipe",stderr:"pipe"});
const play = `module Export
function script_inputs(s,p)
    inputs=s.deserialize(p)
    for (_,steps) in inputs, i in eachindex(steps)
        kind,x=steps[i]
        kind===:frozen && (steps[i]=(:thunk,s.deserialize(IOBuffer(x))))
    end
    inputs
end
end
include(only(ARGS)); t001()`;
const original = file(yard+"/lower.jl").replace("../definition/tools/setup.jl",yard+"/../definition/tools/setup.jl");
const named = original.replace("inputs = map(sources) do s","function lower_session(s)")
  .replace("foreach(((_, steps),)", "inputs = map(lower_session, sources)\nforeach(((_, steps),)");
const once = named.replace("    Core.eval(Main, x)\nend","    Core.eval(Main, y)\nend")
  .replace("push!(steps, (:thunk, copy(y.args[1])))","io=IOBuffer(); serialize(io,y.args[1]); push!(steps, (:frozen, take!(io)))");
assert(original!==named && named!==once);
const cases = ["C018","F001","F012","D0814","D0815","DM052"];
const rebuild = process.argv.includes("--new");
const programs = rebuild ? corpus() : [];
const expected = file("docs/frontier/rfc02/round-1227/count-on-rc2/replay.tsv");
const table = ["id\tmode\tfile_stdout\tmodel_stdout\tstdout_sha256\tnames"];
for (const id of cases) {
  const home = work+"/jobs/"+id, input = (rebuild ? d : home+"/in")+"/"+id+".in";
  const docs = id.startsWith("D");
  let direct:string, model:string;
  if (rebuild) {
    writeFileSync(input,programs.find(p=>p.id===id)!.body);
    const reference = () => {
      const result=jl([...(docs?[yard+"/show_inputs.jl"]:[]),input]);
      assert(result.success && !result.stderr.length);
      return sha(result.stdout);
    };
    direct=reference();
    assert.equal(reference(),direct);
    // The first experiment checked saved thunks against the raw evaluator.
    // With no evaluator folder, require exactly that committed output hash.
    model=expected.split("\n").find(l=>l.startsWith(id+"\tsaved\t"))!.split("\t")[4];
  } else {
    const refs = JSON.parse(file(home+"/reference.json")), a = JSON.parse(file(home+"/answer.json"));
    assert(refs.length===2 && refs.every((r:any)=>r.status===0 && !r.signal && !r.err && r.out===refs[0].out));
    assert(!a.err && a.ending.startsWith("some (returned "));
    direct=sha(Buffer.from(refs[0].out,"base64"));
    model=sha(Buffer.from(a.out,"base64"));
  }
  for (const [mode,source] of [["saved",rebuild?original:""],["named",named],["once",once]]) {
    const path = d+"/"+id+"-"+mode;
    let wrapper = home+"/lowered/"+id+".jl";
    if (source) {
      writeFileSync(path+".jl",source);
      const lower = jl([path+".jl",...(id.startsWith("D")?["--docs"]:[]),input,path+".jls"]);
      if (!lower.success || lower.stderr.includes("CANT ")) throw Error(id+" "+lower.stderr.toString().slice(-400));
      wrapper = path+".wrap.jl";
      writeFileSync(wrapper,file(yard+"/wrapped.jl").replace("@PATH@",JSON.stringify(path+".jls")).replace("@DOCS@",String(id.startsWith("D"))));
    }
    const result = jl(["-e",play,wrapper]);
    if (!result.success || result.stderr.length) throw Error(id+" "+result.stderr.toString().slice(-500));
    const b=result.stdout, digest=sha(b);
    writeFileSync(path+".out",b);
    const row = [id,mode,digest===direct,digest===model,digest,b.toString().match(/#\d+/g)?.join(",")??"-"];
    console.log(row.join("\t"));
    table.push(row.join("\t"));
  }
}
writeFileSync(d+"/results.tsv",table.join("\n")+"\n");
assert.equal(table.join("\n")+"\n",expected,"replay differs from recorded output");
