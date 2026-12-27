// Minimal prompt inputs for the two documentation mismatches. Use separate
// prompts so the error on the first input cannot hide the following ones.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { sha } from "../draw";
const work = process.env.EVAL_WORK + "/world";
const id = "DWorld";
const examples = [
  "typegroup\nend",
  "isdefined(convert(Core.Binding,GlobalRef(Core,:Int)),:partitions)",
  "struct T end; x=T(); struct T a end; x",
];
const input = examples.map(x=>x+"\n\x01\n").join("");
const folder = work+"/reduced";
mkdirSync(folder+"/in",{recursive:true});
writeFileSync(folder+"/in/"+id+".in",input);
writeFileSync(folder+"/inputs.json",JSON.stringify([{id,sha256:sha(input),pending:false,fresh:true}]));
const job = folder+"/jobs/"+id;
const read = (name:string) => JSON.parse(readFileSync(job+"/"+name+".json","utf8"));
const until = new Date(Date.now()+105000).toISOString();
const result = Bun.spawnSync([process.execPath,"docs/frontier/rfc02/round-1227/count-on-rc2/run.ts","1",until,until],
  {env:{...process.env,EVAL_WORK:folder},stdout:"inherit",stderr:"inherit"});
assert(result.success);
console.log("untouched",JSON.stringify(read("reference").map((r:{out:string})=>Buffer.from(r.out,"base64").toString())));
if (!existsSync(job+"/answer.json")) {
  console.log("Evaluation incomplete. Repeat to evaluate an already finished export.");
  process.exit(2);
}
const answer=read("answer");
console.log("definition",JSON.stringify(Buffer.from(answer.out,"base64").toString()),answer.wrapped);
