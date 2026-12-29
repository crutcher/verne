// A fresh source proof of the original book. No observations, replay
// exports, existing project directories or candidate-rule files are read.
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { claim, header } from "../../from-text/claims";
import { check, prepare } from "../../from-text/project";
import { required, rows } from "../common";
import { settings } from "./snapshots";

process.env.BOOK=join(required("MAIN"),"tools/typescript/lib/rules_table.ts");
process.env.JULIA=required("RC1");
required("EVAL_WORK");
const fixed:Record<string,string[]>={
  estimates:["empty_broadcast_type"],
  narrow:["repeated_index_update"],
  phrases:["datatype_method"],
  fresh:["typed_variable_convert"],
  pairseed:["literal_power"],
  rounded:["fraction_to_float"],
  trailing:["div_and_slash"],
  previous:["alias_zero_length"],
  compact:["tuple_of_a_type","sum_grouping","false_times_infinity"],
};
const book=await rows();
if(book.length!==30)throw Error("Expected the original thirty rules");
const free:Record<string,string>={
  empty_broadcast_type:"Core.TypeEgal{Int64}",
  chain_order:"1 2 true",
  sum_grouping:"3.1000000000000014",
};
const assigned=Object.values(fixed).flat();
fixed.text=book.map(r=>r.slug).filter(x=>!assigned.includes(x));
const seen=new Set<string>();
for(const [name,names] of Object.entries(fixed)){
  const {extra,compact,views,fuel,arithmetic}=settings(name);
  const text=header+names.map(slug=>{
    const row=book.find(r=>r.slug===slug);
    if(!row || seen.has(slug)) throw Error(slug);
    seen.add(slug);
    const wanted=row.verdict==="free"?free[slug]:row.answer;
    if(wanted===undefined)throw Error("Missing conjecture "+slug);
    return claim({id:"File"+slug,src:readFileSync(row.file),fuel},Buffer.from(wanted+"\n"),Buffer.alloc(0));
  }).join("");
  console.log(new Date(),name,names.length);
  const dir=prepare(false,true,compact,views,extra);
  const result=check(dir,{Book:text},false,1,arithmetic);
  console.log(dir,result.ok?"accepted":"failed",result.seconds);
  if(!result.ok)throw Error("Inspect "+join(dir,"check.log"));
}
if(seen.size!==30)throw Error("Incomplete");
console.log(new Date(),"Checked all",seen.size,"files in",Object.keys(fixed).length,"libraries");
