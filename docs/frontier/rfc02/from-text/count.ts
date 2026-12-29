// Probe each program, then submit an equality for every candidate run.
// No stale checked module or partially successful batch counts as a proof.
import { copyFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { check, prepare } from "./project";
import { stages, header, type Answer, type Input } from "./claims";
import { candidate } from "./from-text";
import { refusals } from "./refusal";
import { corpus, reference, withException } from "./corpus";

export type Row = Input & {name:string, answer:Answer, stage:string, verdict:string};
export function table(rows:Row[]) {
  return "id\tname\tstage\tverdict\n"+rows.map(r=>[r.id,r.name,r.stage,r.verdict].join("\t")+"\n").join("");
}

export function prove(dir:string, group:Row[], threads=2, arithmetic=true) {
  let todo:Row[]=[];
  for (const r of group) {
    if (r.stage==="raised" && Array.isArray(r.src)) r.verdict="no_error_display";
    else if (["returned","raised","limit","exited"].includes(r.stage)) {
      if (!candidate(r,r.answer)) r.verdict="no_candidate";
      else todo.push(r);
    }
  }
  while (todo.length) {
    const module="Run"+todo[0]!.id;
    const text=header+todo.map(r=>candidate(r,r.answer)).join("");
    const result=check(dir,{[module]:text},false,threads,arithmetic);
    console.error(module,todo.length,result.seconds.toFixed(2)+" s");
    if (result.ok) {
      copyFileSync(join(dir,"src",module+".antt"),join(dir,module+".antt"));
      for (const x of todo) {
        x.verdict = x.answer.status === 0 ? "equal" : "equal_before_report";
        x.stage = x.answer.status === 0 ? "returned" : "raised";
      }
      return;
    }
    writeFileSync(join(dir,module+".log"),result.log);
    const failed=new Set<string>();
    const lines=text.split("\n");
    for (const error of result.log.split(/(?=^error:)/m)) {
      const pos=error.match(new RegExp("/"+module+"\\.antt:(\\d+):"));
      if (!pos) continue;
      const id=lines[Number(pos[1])-1]?.match(/^(?:pub )?claim_(\w+) /)?.[1];
      if (!id) continue;
      const row=todo.find(x=>x.id===id)!;
      row.verdict=/limit|more than [0-9]+ steps|deep recursion/i.test(error.split("\n")[0]!)?"checker_limit":"unproved";
      failed.add(id);
    }
    if (!failed.size) throw Error("Unexpected checker failure. See "+join(dir,module+".log"));
    todo=todo.filter(x=>!failed.has(x.id));
  }
}

function main() {
  const xs=corpus(), rows:Row[]=[];
  for (const mode of ["D","C"]) {
    const group=xs.filter(x=>x.id.startsWith(mode)), dir=prepare(mode==="D");
    console.error("Work directory "+dir);
    for (let n=0;n<group.length;n+=30) {
      const batch=group.slice(n,n+30);
      const r=stages(dir,batch);
      if (!r.ok) {
        writeFileSync(join(dir,"stage-"+n+".log"),r.log);
        if (!r.log.includes("more than 32000000 steps") ||
            r.log.split("\n").some(line=>line.startsWith("error:") && !line.includes("search")) ||
            batch.some(x=>!r.found.has(x.id) && !r.log.includes("stage_"+x.id+" = search")))
          throw Error("Unexpected stage check failure. See "+dir);
      }
      const trial=batch.map(x=>({...x,answer:reference(dir,x.src),stage:r.found.get(x.id)??"limit",verdict:"refused"}));
      for (const x of trial) if (x.stage==="raised" && !candidate(x,x.answer))
        x.answer=withException(dir,x,x.answer);
      prove(dir,trial);
      const probe=trial.filter(x=>x.stage==="limit" && x.verdict!=="checker_limit");
      const stops=refusals(dir,probe);
      const rejected=refusals(dir,probe.filter(x=>!stops.has(x.id)),2,true);
      for (const x of trial) if (x.stage==="limit") {
        if (stops.has(x.id)) { x.stage="definition_stop"; x.verdict="refused"; }
        else if (rejected.has(x.id)) { x.stage="refused_translation"; x.verdict="refused"; }
        else x.verdict="unclassified";
      }
      rows.push(...trial);
      writeFileSync(join(dir,"table.tsv"),table(rows));
      console.error(n+trial.length+" of "+group.length);
    }
  }
  process.stdout.write(table(rows));
}
if (import.meta.main) main();
