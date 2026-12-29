// A reading of the first run, independent of the comparison driver.
// Classify only observations that differ. Keep unrecognised ones visible.
import {join} from "node:path";
import {writeFileSync} from "node:fs";
import {read,required} from "../common";
import type {Trial} from "./stock";

const groups:[RegExp,string][]=[
  [/^ctrl_chain_/, "comparison rereads its middle name"],
  [/^ctrl_redirect_(last|first|computed)$|^arr_store_/, "store computes part of target early"],
  [/^arr_splat_/, "update expands indices twice"],
  [/^num_(zip|take|last)_/, "minimum of wrapped lengths"],
  [/^arr_filter_/, "filter unpacks twice"],
  [/^arr_plane_/, "open question about end after a matrix mask"],
  [/^num_(cycle|slice)_/, "wrapped range used to check a position"],
  [/^ctrl_update_name_name_/, "#3570 and #3596 in the same call"],
  [/^ctrl_redirect_one$|^ctrl_update_name_/, "#3570"],
  [/^ctrl_callee_|^ctrl_update_call_name_/, "#3596"],
  [/^ctrl_capture_/, "#936"],
  [/^(ctrl|arr)_unpack_/, "#3035"],
  [/^ctrl_length_|^num_apply_/, "#2926"],
  [/^arr_(product|chunks)_/, "#3047"],
  [/^arr_empty_/, "#3427"],
  [/^arr_(wrapped|paired)_/, "#3614"],
  [/^num_(subset|singleton_subset)_/, "#540"],
  [/^num_(method|bounded|tail|singleton|val|vararg)_/, "#3043"],
  [/^num_fraction_/, "#3038"],
];
const dir=join(required("EVAL_WORK"),"cross-all");
const tests:Trial[]=JSON.parse(read(join(dir,"cases.json")));
const different=new Map<string,number>();
const pairs=new Set<string>(), leads=new Set<string>();
const lines=read(join(dir,"result.tsv")).trimEnd().split("\n");
if(lines.length!==tests.length)throw Error("Incomplete observations");
const ledger=["program\treading"];
let directed=0;
for(const [i,t] of tests.entries()){
  const [id,grade]=lines[i]!.split("\t");
  if(t.id!==id || grade==="error")throw Error(t.id);
  const pair=[t.a,t.b].sort().join("/");
  if(!id.startsWith("save_")){
    directed++;
    pairs.add(pair);
  }
  if(grade==="equal")continue;
  if(grade!=="different")throw Error(lines[i]);
  const label=groups.find(([re])=>re.test(id))?.[1]??"inspect";
  leads.add(pair);
  ledger.push(id+"\t"+label);
  different.set(label,(different.get(label)??0)+1);
}
console.log(directed,"directed programs on",pairs.size,"pairs");
console.log(ledger.length-1,"differences on",leads.size,"pairs");
for(const [label,count] of different)console.log(count,label);
writeFileSync(join(dir,"readings.tsv"),ledger.join("\n")+"\n");
