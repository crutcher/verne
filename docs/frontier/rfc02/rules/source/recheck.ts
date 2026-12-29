// Rebuild a library and the lowerer's contracts in a fresh directory.
// Read the actual observation of every decided row as a conjecture.
// No stage diagnostic and no Julia reference run can discharge a goal.
import { inTrial } from "./compact";
import { join } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { read, rows, required } from "../common";
import { prepare, check } from "../../from-text/project";
import { header, claim } from "../../from-text/claims";

const root=required("EVAL_WORK"), main=required("MAIN");
process.env.JULIA=required("RC1");
const compact=process.argv.includes("--compact");
const names=process.argv.slice(2).filter(x=>x!=="--compact");
if (!names.length) throw Error("Supply the directories whose decisions to recheck");
const claims:string[]=[];
for (const name of names) {
  process.env.BOOK=name==="book"?join(main,"tools/typescript/lib/rules_table.ts"):join(root,name,"files.json");
  const before=claims.length;
  for (const r of await rows()) {
    if (compact && !inTrial(name,r.slug)) continue;
    const x=JSON.parse(read(join(root,name,r.slug,compact?"compact.json":"text.json")));
    if (x.verdict!=="equal" && x.verdict!=="equal_before_report") continue;
    const source=readFileSync(r.file);
    if (x.verdict==="equal_before_report" && !x.caught) throw Error("No exception name for "+r.slug);
    claims.push(claim({id:"File"+r.slug,src:source,fuel:60000},
      Buffer.from(x.out),Buffer.from(x.err??""),x.caught));
  }
  console.error(name,claims.length-before);
}
if (!claims.length) throw Error("No decisions");
const dir=prepare(false,true,compact,names.length===1 && names[0]==="views");
console.error("Fresh directory",dir);
let failed=false;
for (let i=0;i<claims.length;i+=32) {
  const part=claims.slice(i,i+32);
  const r=check(dir,{["Checked"+i]:header+part.join("")},false,1);
  if (!r.ok) {
    writeFileSync(join(dir,"failure"+i+".log"),r.log);
    console.error("Failed batch",i,r.log.match(/claim_File\w+/g),r.log.slice(0,300));
    failed=true;
    continue;
  }
  console.error("Checked",i+part.length,"of",claims.length,"in",r.seconds.toFixed(1),"seconds this batch");
}
if (failed) throw Error("Some decisions failed to check in "+dir);
