// Collect the exact file bytes. First let AnTT find a terminal stage,
// then require a closed equality for every proposed answer at that stage.
// The conjecture supplies no data to the library or to the evaluator.
import { join } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { read, required, rows, save } from "../common";
import { prove, type Row } from "../../from-text/count";
import { stages, type Answer } from "../../from-text/claims";
import { settings } from "./snapshots";
import { host } from "../source/sight";

const dir=required("PROJECT"), root=required("EVAL_WORK"), book=required("BOOK");
const tag=process.env.SEED??"text";
const {fuel,arithmetic}=settings(tag);
const filter=new RegExp("^(?:"+(process.env.FILES??".*")+")$");
const batch:(Row&{path:string})[]=[];
const known:Record<string,string>={
  local_arg:"101",global_arg:"101",local_callee:"101",stored_arg:"101",
  called_arg:"101",direct_kw:"1",reference:"101"
};
for(const group of process.argv.slice(2)) {
  const d=join(root,group);
  process.env.BOOK=group==="book"?book:join(d,"files.json");
  for(const r of await rows()) {
    if (!filter.test(r.slug)) continue;
    const path=join(d,r.slug);
    const answer=host(JSON.parse(read(join(path,"rc2.json"))));
    if (answer.stop) throw Error(r.slug+" rc2 "+answer.stop);
    if (group==="book" && r.verdict!=="free") answer.out=r.answer+"\n";
    if (tag==="showtypes" && r.slug==="type_in_value_tuple") answer.out="Val{(Int64,)}\n";
    if (tag==="estimates" && r.slug==="empty_broadcast_type") answer.out="Core.TypeEgal{Int64}\n";
    if (r.slug==="unsafe_trunc_nan") answer.out="0\n";
    if (group==="params" || /^type_in_value_tuple_[123]$/.test(r.slug)) {
      answer.out=r.slug.startsWith("param_alone")?"":r.slug==="type_in_value_tuple_3"?"true\ntrue\ntrue\n":"true\n";
      delete answer.caught;
    }
    if (group==="focus" && r.slug in known) {
      answer.out=known[r.slug]+"\n";
      delete answer.caught;
    }
    if (group==="focus" && r.slug==="missing_arg") {
      answer.out="";
      answer.caught="UndefVarError";
    }
    const a:Answer={status:answer.caught?1:0,caught:answer.caught,out:[...Buffer.from(answer.out)],err:[]};
    batch.push({id:"File"+r.slug,src:readFileSync(r.file),name:r.slug,fuel,answer:a,
      stage:"limit",verdict:"refused",path});
  }
}
if (!batch.length) throw Error("No cases");
function report() {
  for (const x of batch) {
    const pass=x.verdict==="equal" || x.verdict==="equal_before_report";
    save(join(x.path,tag+".json"),{stage:x.stage,verdict:x.verdict,
      out:pass?Buffer.from(x.answer.out).toString():undefined,caught:pass?x.answer.caught:undefined});
  }
}
console.log(new Date(),dir,tag,batch.length);
if (!process.env.CONJECTURES_ONLY && arithmetic) {
const trial=stages(dir,batch,1);
const log=join(dir,"stage-"+batch[0]!.id+".log");
writeFileSync(log,trial.log);
if(!trial.ok && (!trial.log.includes("more than 32000000 steps") ||
  trial.log.split("\n").some(s=>s.startsWith("error:") && !s.includes("search")) ||
  batch.some(x=>!trial.found.has(x.id) && !trial.log.includes("stage_"+x.id+" = search"))))
  throw Error("Unexpected stage check failure. See "+log);
for(const x of batch)x.stage=trial.found.get(x.id)??"limit";
report();
console.log(new Date(),Object.fromEntries([...new Set(batch.map(x=>x.stage))].map(k=>[k,batch.filter(x=>x.stage===k).length])));
}
prove(dir,batch,1,arithmetic);
report();
console.log(new Date(),"Checked",batch.filter(x=>x.verdict.startsWith("equal")).length,
  "inspect",batch.filter(x=>x.verdict==="unproved").map(x=>x.name));
