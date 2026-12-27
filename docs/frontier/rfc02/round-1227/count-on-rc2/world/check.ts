// Use the checker itself on a tiny script. A Boolean avoids the question
// of how to compare world numbers from different sessions.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync, existsSync, unlinkSync } from "node:fs";
import { antt } from "../../../evaluator/find";
import { read, wanted } from "../../../evaluator/answer";
import { work } from "../corpus";
import { sha, file } from "../draw";

const dir = work+"/world/short", id="Binding", home=dir+"/jobs/"+id;
const input = [
  "println(isdefined(convert(Core.Binding,GlobalRef(Core,:Int)),:partitions))",
  "println(first(keys(IdDict(true=>1,1=>2))))",
].join("\n")+"\n";
mkdirSync(dir+"/in",{recursive:true});
writeFileSync(dir+"/in/"+id+".in",input);
writeFileSync(dir+"/inputs.json",JSON.stringify([{id,sha256:sha(input),pending:false,fresh:true}]));
const cold = process.argv.includes("--cold");
if (!existsSync(home+"/answer.json")) {
  const deadline = new Date(Date.now()+105000).toISOString();
  const p = Bun.spawnSync([process.execPath,"docs/frontier/rfc02/round-1227/count-on-rc2/run.ts","1",deadline,deadline],
    {env:{...process.env,EVAL_WORK:dir,KEEP_FOR_CHECK:id},stdout:"inherit",stderr:"inherit"});
  assert(p.success && existsSync(home+"/answer.json"),"incomplete export or evaluation");
}
const cwd=home+"/project", image=cwd+"/src/"+id+"Image.antt", run="src/Run"+id+".antt";
const a=JSON.parse(file(home+"/answer.json"));
assert.equal(file(home+"/in/"+id+".in"),input);
assert.equal(sha(file(image)),a.image);
const expect=wanted(file(cwd+"/"+run),file(image),"answer");
const refs=JSON.parse(file(home+"/reference.json"));
for (const ref of refs) {
  assert(!ref.signal && !ref.err && ref.status===0);
  assert.deepEqual(Buffer.from(ref.out,"base64"),expect.out);
}
assert(!expect.err.length && !a.err);
console.log("direct and wrapper",JSON.stringify(expect.out.toString()));
console.log("evaluator",JSON.stringify(Buffer.from(a.out,"base64").toString()),a.wrapped);
const nf=Bun.spawnSync([antt(),"nf","--whole",...(cold ? ["--no-cache"] : []),
  "-j","1","--process-memory","3GiB",run,"answer"],{cwd,timeout:105000});
assert(nf.success,nf.stderr.toString().slice(-700));
const report=read(nf.stdout.toString());
console.log(cold?"cold":"warm",report.code,expect.budget-report.left,report.end,JSON.stringify(report.out.toString()));
assert.equal(report.code,4);
assert.equal(expect.budget-report.left,a.wrapped.moves);
assert.equal(report.end,a.ending);
assert.equal(report.out.toString("base64"),a.out);
assert.equal(report.err.toString("base64"),a.err);
if (cold) unlinkSync(image);
