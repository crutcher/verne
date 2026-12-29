// Hold the stored value fixed and vary the declaration. These predictions
// come from the field types, without running Julia on the examples.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { claim, header } from "../../from-text/claims";
import { check, prepare } from "../../from-text/project";
import { required, save } from "../common";

export const parameters:[string,string,boolean][]=[
  ["plain","Int",true],
  ["bits","(1,)",true],
  ["nested","((Int,),)",false],
  ["type","(Int,)",false],
  ["named","(a=Int,)",false],
  ["value","(a=1,)",true],
  ["exact","NamedTuple{(:a,), Tuple{Int}}((1,))",true],
  ["wide","NamedTuple{(:a,), Tuple{Any}}((1,))",false],
  ["nested_wide","(NamedTuple{(:a,), Tuple{Any}}((1,)),)",false],
  ["nested_named","(a=((b=Int,),),)",false],
  ["nested_bits","(a=((b=1,),),)",true],
  ["symbols","(a=(:x,:y),)",true],
];

if(import.meta.main){
  process.env.JULIA=required("RC1");
  const script=(value:string)=>"Val{"+value+"}\n";
  const text=header+parameters.map(([id,value,ok])=>
    claim({id:"File"+id,src:Buffer.from(script(value)),fuel:60000},
      Buffer.alloc(0),Buffer.alloc(0),ok?undefined:"TypeError")).join("");
  const dir=prepare(false,true,false,false,["extension"]);
  console.log(dir);
  const proof=check(dir,{Parameters:text},false,1);
  if(!proof.ok) throw Error("Inspect "+join(dir,"check.log"));
  // Record a source result only after the whole set of claims checks.
  const work=join(required("EVAL_WORK"),"braces");
  mkdirSync(work,{recursive:true});
  save(join(work,"files.json"),parameters.map(([slug,value,ok])=>{
    const file=join(work,slug+".jl");
    writeFileSync(file,script(value));
    mkdirSync(join(work,slug),{recursive:true});
    save(join(work,slug,"text.json"),{out:"",caught:ok?undefined:"TypeError"});
    return {slug,file};
  }));
  console.log("Accepted",parameters.length,proof.seconds);
}
