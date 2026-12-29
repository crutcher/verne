// Read the published source cells as conjectures. No sight files,
// lowering exports, previous scratch projects or rc2 runs are needed.
import { join } from "node:path";
import { mkdtempSync, readFileSync } from "node:fs";
import { claim, header } from "../../from-text/claims";
import { check, prepare } from "../../from-text/project";
import { read, required, rows } from "../common";
import { settings } from "./snapshots";

const work=mkdtempSync(join(required("EVAL_WORK"),"verify-"));
process.env.EVAL_WORK=work;
process.env.JULIA=required("RC1");
await import("./files");
await import("./focus");
await import("./params");
await import("./methods");
await import("./iterators");
await import("./positions");

// Each nonempty stdout in these tables ends with a newline. The table
// writer hides the final one. A throw here has no preceding output.
const batches=new Map<string,string[]>();
const controls={iterators:7,sizes:4};
const positions={marks:2,prefixes:2};
const counts=process.argv.includes("--iterators")?controls:process.argv.includes("--positions")?positions:{
  ...controls,...positions,
  original:10,first:4,second:4,third:4,focus:9,params:11,methods:10
};
for(const [name,want] of Object.entries(counts)) {
  process.env.BOOK=join(work,name,"files.json");
  const inputs=await rows();
  const lines=read(join(import.meta.dir,name+".md")).split("\n").filter(l=>l.startsWith("| ")).slice(1);
  if(lines.length!==inputs.length)throw Error("Wrong number of rows in "+name);
  let n=0;
  for(const [i,row] of inputs.entries()){
    const [file,cell]=lines[i]!.slice(2).split(" | ",2);
    const id=file!.replaceAll("*","");
    if(id!==row.slug)throw Error("Expected "+row.slug);
    const goal=cell!.trim();
    if(goal.startsWith("stop "))continue;
    const m=goal.match(/^(?:\((\w+)\) )?(?:`(.*)`|∅|throws (\w+))$/);
    if(!m)throw Error("Unknown observation for "+id);
    const lib=m[1]??"text";
    const out=m[2]===undefined?"":JSON.parse('"'+m[2].replaceAll("\\|","|")+'"')+"\n";
    const text=claim({id:"File"+id,src:readFileSync(row.file),fuel:settings(lib).fuel},
      Buffer.from(out),Buffer.alloc(0),m[3]);
    if(!batches.has(lib))batches.set(lib,[]);
    batches.get(lib)!.push(text);
    n++;
  }
  if(n!==want)throw Error("Expected "+want+" results in "+name);
}
let checked=0;
for(const [lib,claims] of batches) {
  const {compact,views,extra,arithmetic}=settings(lib);
  console.log(new Date(),lib,claims.length);
  const dir=prepare(false,true,compact,views,extra);
  const r=check(dir,{Published:header+claims.join("")},false,1,arithmetic);
  if(!r.ok)throw Error("Inspect "+join(dir,"check.log"));
  checked+=claims.length;
  console.log(dir,"accepted",r.seconds);
}
console.log(new Date(),"Checked",checked,"published results");
