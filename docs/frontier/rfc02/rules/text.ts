// A stage witness gives the first barrier. For a normal return we also
// require a checked equality of the result, including both streams.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { root, read, rows, work, save } from "./common";
import { stops } from "./stops";
const front = join(root,"from-text");
const { prepare } = await import(join(front,"project.ts"));
const { stages } = await import(join(front,"claims.ts"));
const { prove } = await import(join(front,"count.ts"));
const dir = prepare();
console.error("Text project",dir);
const list = await rows();
const xs = list.map(r=>({id:r.id,slug:r.slug,src:readFileSync(r.file),fuel:60000}));
const trial = stages(dir,xs,1);
writeFileSync(join(dir,"stages.log"),trial.log);
if (!trial.ok && (!trial.log.includes("more than 32000000 steps") ||
    trial.log.split("\n").some((s:string)=>s.startsWith("error:") && !s.includes("search")) ||
    xs.some(x=>!trial.found.has(x.id) && !trial.log.includes("stage_"+x.id+" = search"))))
  throw Error("Unexpected stage failure in "+dir);
const batch = xs.map((x,i)=>{
  const a = JSON.parse(read(join(work,x.slug,"rc2.json")));
  if (a.code!==0 || a.err) throw Error("Need a clean rc2 answer for "+x.id);
  const out = list[i].answer+"\n";
  return {...x,stage:trial.found.get(x.id)??"limit",verdict:"refused",out,reference:a.out,
    answer:{status:0,out:[...Buffer.from(out)],err:[]}};
});
prove(dir,batch,1);
// A book correction can differ from Julia. Try Julia too if needed.
const other = batch.filter(x=>x.verdict==="unproved" && x.out!==x.reference);
for (const x of other) {
  x.out=x.reference;
  x.answer.out=[...Buffer.from(x.out)];
}
prove(dir,other,1);
const runtime = batch.filter(x=>["refused_definition","missing_row"].includes(x.stage));
await stops(dir,runtime);
for (const x of batch) {
  const reason = x.stage==="refused_definition"?"cannot exclude an omitted method":
    x.stage==="missing_row"?"image lacks "+(x.slug==="sum_grouping"?"sum":"//"):undefined;
  save(join(work,x.slug,"text.json"),{stage:x.stage,verdict:x.verdict,reason,
    out:x.verdict==="equal"?x.out:undefined});
}
