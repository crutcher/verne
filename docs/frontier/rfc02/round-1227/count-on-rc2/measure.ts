// Evaluate the same Report as evaluator/batch.ts, without altering AnTT's cache.
// Save both raw streams, including bytes that are not UTF-8.
import { mkdirSync, writeFileSync, rmSync, renameSync, unlinkSync } from "node:fs";
import assert from "node:assert/strict";
import { judge, parse, report, said, showEnding, wanted } from "../../evaluator/answer";
import { print, rootOf } from "../../evaluator/core";
import { pack } from "../../evaluator/pack";
import { evaluate } from "../../evaluator/evaluate";
import { antt, evaluator, project } from "../../evaluator/find";
import { work } from "./corpus";
import { file, sha } from "./draw";

const id = process.argv[2], home = work+"/jobs/"+id, here = home+"/project", dir = here+"/src/";
const imageFile = dir+id+"Image.antt", run = file(dir+"Run"+id+".antt"), image = file(imageFile);
assert(image.startsWith("-- Small programs and how they end in Julia 1.14.0-rc2,"));
const want = wanted(run,image,"answer");
assert.equal(want.budget,20_000_000);
assert(run.includes("(1, n, some x, all_said o [], all_said e [])"));
const scratch = home+"/evaluate", path = scratch+"/"+id;
mkdirSync(scratch);
writeFileSync(here+"/antt-project.json", project("many",{julia:work+"/checked"}));
writeFileSync(dir+"Lib.antt", "pub mod "+id+"Image\npub mod Run"+id+"\npub mod Batch\n");
const program = {id,image:id,term:"answer"};
function measure() {
  print(antt(),here,scratch,[program]);
  pack(path+".core",rootOf(program),path+".pack",scratch+"/shared.core");
  const limit = Number(process.env.JUDGE_SECONDS ?? 600);
  assert(Number.isSafeInteger(limit) && limit > 0);
  const {wire,over,ns} = evaluate(evaluator(),[path+".pack","--disable=0"],limit);
  assert(over);
  const value = parse(wire,JSON.parse(file(path+".pack.json")).ctors);
  const answer = said(value), ending = showEnding(report(value).end);
  const wrapped = judge(answer,want);
  const n = ending.match(/^some \(uncaught \(\w+ \(named (\d+) /)?.[1];
  const type = n && image.match(new RegExp("^  record \\{ name = '([^']+)'; .* -- "+n+" ","m"))?.[1];
  return {ns,wrapped,ending,type,out:answer.out.toString("base64"),err:answer.err.toString("base64")};
}
let result;
try { result = measure(); }
catch (e) { result = {failed:String(e)}; }
writeFileSync(home+"/answer.tmp",JSON.stringify({...result,image:sha(image)}));
renameSync(home+"/answer.tmp",home+"/answer.json");
rmSync(scratch,{recursive:true});
// A small diagnostic can keep its image until the independent AnTT run.
if (process.env.KEEP_FOR_CHECK !== id) unlinkSync(imageFile);
console.log(id,...("failed" in result ? [result.failed] : [result.wrapped.verdict,result.wrapped.moves]));
