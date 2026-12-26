// On a search limit try just one equality. Keep only a fully checked group.
import {copyFileSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import {header, input, type Input} from "./claims";
import {here, open, check, read} from "./project";

export function question(x:Input, predicate:string) {
  const prompts=Array.isArray(x.src), args="src_"+x.id+" "+x.fuel;
  return input(x)+`
pub stop_${x.id} : ${predicate} (${prompts?"from_prompts":"from_text"} ${args}) ≡ true
${open}
stop_${x.id} = ap ${predicate} (${prompts?"same_session":"same_run"} ${args}) ∙ refl
`;
}

export function refusals(dir:string, xs:Input[], threads=2, translation=false) {
  let todo=xs;
  const Refusal=read(join(here,"src/Refusal.antt"));
  while (todo.length) {
    const name=(translation?"Reject":"Stops")+todo[0]!.id;
    const predicate=translation?"untranslated":"refused";
    const imports="from std.Bool use true\nfrom std.Path use ap\nfrom own.Refusal use "+predicate+"\n";
    const source=header+imports+todo.map(x=>question(x,predicate)).join("");
    const r=check(dir,{Refusal,[name]:source},false,threads);
    console.error(name,todo.length,r.seconds.toFixed(2)+" s");
    if (r.ok) {
      copyFileSync(join(dir,"src",name+".antt"),join(dir,name+".antt"));
      break;
    }
    writeFileSync(join(dir,name+".log"),r.log);
    const ids=new Set([...r.log.matchAll(/^\s*\d+ \| (?:pub )?stop_(\w+) /gm)].map(m=>m[1]));
    const rest=todo.filter(x=>!ids.has(x.id));
    if (rest.length===todo.length) throw Error("Unexpected refusal check failure. See "+dir);
    todo=rest;
  }
  return new Set(todo.map(x=>x.id));
}
