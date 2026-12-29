import { join } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { required, save } from "../common";
const dir=join(required("EVAL_WORK"),"params");
mkdirSync(dir,{recursive:true});
// Does admitting a type as a parameter extend to a type inside a tuple?
const programs:Record<string,string>={
  param_type:"println(Val{(Int,)} isa Type)",
  param_bits:"println(Val{(1,)} isa Type)",
  param_plain:"println(Val{Int} isa Type)",
  param_nested:"println(Val{((Int,),)} isa Type)",
  param_alone:"Val{(Int,)}",
  param_alone_bits:"Val{(1,)}",
  param_alone_plain:"Val{Int}",
  // Hold the value fixed and vary only the declared field type.
  param_alone_exact:"Val{NamedTuple{(:a,), Tuple{Int}}((1,))}",
  param_alone_wide:"Val{NamedTuple{(:a,), Tuple{Any}}((1,))}",
  param_alone_named:"Val{(a=Int,)}",
  param_alone_value:"Val{(a=1,)}",
};
save(join(dir,"files.json"),Object.entries(programs).map(([slug,body])=>{
  const file=join(dir,slug+".jl");
  writeFileSync(file,body+"\n");
  return {slug,file};
}));
