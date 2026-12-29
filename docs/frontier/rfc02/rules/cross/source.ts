// Test conjectures, independently of Julia output. A returned stage
// alone says nothing about the value. The equality must also check.
import {join} from "node:path";
import {readFileSync} from "node:fs";
import {required,rows,save} from "../common";
import {prepare} from "../../from-text/project";
import {stages} from "../../from-text/claims";
import {prove,type Row} from "../../from-text/count";
import {settings} from "../third/snapshots";

const work=join(required("EVAL_WORK"),"witness");
process.env.BOOK=join(work,"files.json");
const conjectures:Record<string,string>={
  invalid_names:"false", used_names:"false",
  chain:"false", fixed_chain:"false",
  global_chain:"false\n3",global_saved:"false\n3",
  core_chain:"false\n3",core_saved:"false\n3",
  count_zip:"0\n2",
  tail_store:"12", splat_store:"123", fixed_store:"123",
  splat_read:"[10, 21]",fixed_read:"[10, 21]",
  selected:"[1]",selected_loop:"[1]",
  empty_zip:"-9223372036854775808", short_zip:"0",
  empty_take:"-9223372036854775808", skip_zip:"2"
};
const lib=process.env.SEED??"text";
const {extra,compact,views,fuel}=lib==="short_ranges"
  ? {...settings("ranges"),extra:[lib]} : settings(lib);
const batch:Row[]=[];
for(const {slug,file} of await rows()){
  if(!(slug in conjectures))throw Error(slug);
  if(process.argv.length>2 && !process.argv.slice(2).includes(slug))continue;
  const out=[...Buffer.from(conjectures[slug]+"\n")];
  batch.push({name:slug,id:"Case"+slug,src:readFileSync(file),fuel,answer:{out,err:[],status:0},
    stage:"limit",verdict:"refused"});
}
if(!batch.length)throw Error("No inputs");
const dir=process.env.PROJECT??prepare(false,true,compact,views,extra);
console.log(new Date(),lib,dir);
const r=stages(dir,batch,1);
// A search budget is only for classifying stops. Try a direct equality
// for every input without a stage witness, including failed searches.
if(!r.ok)console.warn("Stage search incomplete. Checking undecided outputs directly.");
for(const x of batch)x.stage=r.found.get(x.id)??"limit";
console.log(new Date(),batch.map(x=>x.name+" "+x.stage).join("\n"));
prove(dir,batch,1);
for(const x of batch){
  const ok=x.verdict==="equal";
  if(!ok && x.stage==="returned")console.log("Still open",x.name);
  save(join(work,x.name,"text.json"),{lib,stage:x.stage,verdict:x.verdict,
    out:ok?Buffer.from(x.answer.out).toString():undefined});
}
