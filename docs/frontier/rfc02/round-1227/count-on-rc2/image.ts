// Follow one corrected set of statements all the way through export and
// measurement. Keep the experiment entirely outside the scoring folders.
import { copyFileSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { work } from "./corpus";
import { file, sha } from "./draw";
import { wanted } from "../../evaluator/answer";

const id = "F012";
const saved = work+"/jobs/"+id, stem=work+"/frozen/"+id+"-once";
const experiment = mkdtempSync(work+"/frozen/image-");
const cwd=experiment+"/jobs/"+id, src=cwd+"/project/src";
mkdirSync(src,{recursive:true});
symlinkSync(work+"/checked",experiment+"/checked");
const rc2=process.env.RC2 ?? process.env.HOME+"/.local/opt/julia-1.14.0-rc2/bin/julia";
const env={...process.env,EVAL_WORK:experiment,JULIA_DEPOT_PATH:work+"/depot:",OPENBLAS_NUM_THREADS:"1",
  PATIENCE:"20000000",JUDGE_ANYWAY:"1",MOVES:"20000000",TMPDIR:cwd};
// The image is a new export of one t001. Its runner reads calls[0] from
// the new image and has no output constants from the original experiment.
const run="Run"+id+".antt";
copyFileSync(saved+"/project/src/"+run,src+"/"+run);
const wrapper=file(stem+".wrap.jl").replace("    step((kind, x))",`
    for (_, steps) in inputs, i in eachindex(steps)
        kind, data = steps[i]
        if kind === :frozen
            steps[i] = (:thunk, Base.invokelatest(Serialization.deserialize, IOBuffer(data)))
        end
    end
    step((kind, x))`);
assert(wrapper.includes(stem+".jls") && wrapper.includes(":frozen"));
const program=cwd+"/"+id+".jl";
writeFileSync(program,wrapper);
const start=Date.now();
const p=Bun.spawnSync([rc2,"-O1","--startup-file=no","--threads=1","-C","x86-64",
  work+"/definition/tools/export.jl","--batch",program,src],{env,cwd,timeout:80000});
assert(p.success,p.stderr.toString().slice(-500));
assert(!p.stderr.length,p.stderr.toString().slice(-500));
const input = file(src+"/"+id+"Image.antt");
assert(input.includes("1 calls and 0 throws."));
const native=wanted(file(src+"/"+run),input,"answer");
const refs=JSON.parse(file(saved+"/reference.json"));
assert.equal(refs.length,2);
for (const r of refs) {
  assert(!r.signal && !r.err && r.status===0);
  assert.equal(native.out.toString("base64"),r.out);
  assert.equal(native.err.length,0);
}
const result=Bun.spawnSync([process.execPath,"--smol","docs/frontier/rfc02/round-1227/count-on-rc2/measure.ts",id],
  {env,timeout:Math.max(1,110000-(Date.now()-start)),stdout:"inherit",stderr:"inherit"});
assert(result.success);
const answer=JSON.parse(file(cwd+"/answer.json"));
assert.equal(answer.wrapped.verdict,"right");
assert(answer.ending.startsWith("some (returned "));
assert.equal(answer.err,"");
assert.equal(answer.out,refs[0].out);
const before=JSON.parse(file(saved+"/answer.json"));
assert.notEqual(before.out,answer.out);
console.log(id,"matches both references",native.out.length,"bytes",sha(native.out),
  "moves before and after",before.wrapped.moves,answer.wrapped.moves);
