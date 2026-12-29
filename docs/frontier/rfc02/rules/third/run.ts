// Each Julia export has its own process. Use one worker for each checker.
// In --pair mode run only the two-file keyword experiment.
import { join, resolve } from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import { settings } from "./snapshots";
import { prepare } from "../../from-text/project";
import { read, required, save } from "../common";

const work=resolve(required("EVAL_WORK")), here=import.meta.dir;
const pair=process.argv.includes("--pair");
const sets=pair?["focus"]:["book","original","first","second","third","focus","params","methods","iterators","sizes","marks","prefixes"];
const book=pair?join(work,"focus/files.json"):join(required("MAIN"),"tools/typescript/lib/rules_table.ts");
process.env.BOOK=book;
process.env.JULIA=required("RC1");
process.env.EXPORT_SECONDS??="600";
process.env.NF_SECONDS??="1150";
process.env.NF_MEMORY??="8GiB";
function run(name:string,args:string[]=[],env:Record<string,string>={}) {
  const result=Bun.spawnSync(["nice","-n","19","bun",join(here,name+".ts"),...args],
    {env:{...process.env,...env},stderr:"inherit",stdout:"inherit"});
  if(result.exitCode!==0) throw Error(name+" failed");
}
if(sets.some(s=>existsSync(join(work,s))))throw Error("Use an empty work directory");
for(const s of sets)mkdirSync(join(work,s),{recursive:true});
if(!pair){run("files");run("params");run("methods");run("iterators");run("positions");}
run("focus");
if(pair)save(book,JSON.parse(read(book)).slice(0,2));
for (const s of sets) {
  const d=join(work,s), BOOK=s==="book"?book:join(d,"files.json");
  run("../direct",[d],{BOOK});
  run("../export",[d],{BOOK,JULIA:required("RC2"),JUDGE_ANYWAY:"1",PATIENCE:"5000000"});
  run("../image",[d],{BOOK});
}
function library(name:string) {
  const {compact,views,extra}=settings(name);
  return prepare(false,true,compact,views,extra);
}
const PROJECT=library("text");
run("text",pair?sets:["focus","original","first","params"],{PROJECT});
if(!pair){
  run("text",["methods","iterators","sizes"],{PROJECT});
  run("text",["marks","prefixes"],{PROJECT});
  run("text",["marks","prefixes"],{SEED:"buffers",PROJECT:library("buffers")});
  run("text",["book"],{PROJECT});
  run("text",["second","third"],{PROJECT});
  run("text",["original","first","second","third"],{SEED:"scalars",
    PROJECT:library("scalars"),
    FILES:"(integer_to_float|promotion_to_any|unsafe_trunc_nan|space_after_sign|two_writes_one_index|empty_enumerate|divide_after_widening|one_abstract_type|tuple_and_vector|descending_slice|nextind_past_end)(_[123])?"});
  run("text",["first","second"],{SEED:"floats",PROJECT:library("floats"),
    FILES:"keep_iterable_[12]|unselected_branch_1"});
  run("text",["original"],{SEED:"showtypes",PROJECT:library("showtypes"),
    FILES:"type_in_value_tuple|one_abstract_type|tuple_and_vector"});
  run("text",["sizes"],{SEED:"ranges",PROJECT:library("ranges")});
  run("text",["iterators","sizes"],{SEED:"streams",PROJECT:library("streams"),
    FILES:"zip_.*|cycle_done|size_stateful"});
  for(const [SEED,FILES] of Object.entries({
    compact:"tuple_of_a_type|div_and_slash|sum_grouping|false_times_infinity|datatype_method",
    display:"typed_variable_convert|literal_power|datatype_method|tuple_of_a_type",
    decimal:"div_and_slash|false_times_infinity",
    pairseed:"datatype_method|literal_power",
    precision:"fraction_to_float",
    rounded:"fraction_to_float",
    previous:"alias_zero_length",
    fresh:"typed_variable_convert|datatype_method",
    estimates:"empty_broadcast_type",
    words:"datatype_method",
    phrases:"datatype_method",
    trailing:"div_and_slash",
    narrow:"repeated_index_update",
    views:"repeated_index_update"
  })){
    const project=library(SEED);
    run("text",["book"],{PROJECT:project,SEED,FILES});
    if(SEED==="fresh")run("text",["methods"],{PROJECT:project,SEED,FILES:"typed_display|qualified_called"});
  }
}
run("table",pair?["--pair"]:[]);
if(pair){
  const [bare,saved]=JSON.parse(read(join(work,"sights.json")));
  if(bare.file!=="local_arg" || saved.file!=="stored_arg" ||
      [bare,saved].some((r,i)=>r.all.some((x:any,j:number)=>x.stop || x.caught ||
         x.out!==((i||!j)?"101\n":"10\n"))))
    throw Error("Inspect sights.json. The comparison changed.");
}
