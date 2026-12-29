// Materialize exactly the stored draw, before running any of the routes.
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { variations } from "./variations";
import { required, save } from "../common";

const work=required("EVAL_WORK");
const lot=(await Bun.file(join(import.meta.dir,"lot.txt")).text()).trim().split("\n");
const selected=await Bun.file(join(import.meta.dir,"entries.json")).json();
if(lot.length!==30 || Object.keys(variations).length!==lot.length || selected.length!==lot.length) throw Error("Incomplete lot");
for (const [name,n] of [["original",-1],["first",0],["second",1],["third",2]] as const) {
  const base=join(work,name);
  mkdirSync(base,{recursive:true});
  const files=[];
  for (const [i,row] of selected.entries()) {
    if (row.slug!==lot[i]!.split(" ")[1]) throw Error(row.slug);
    const v=variations[row.slug]!;
    if (v.length!==3 || new Set(v).size!==3 || v.some(t=>t.split("\n").length>6)) throw Error(row.slug);
    const slug=row.slug+(n<0?"":"_"+(n+1));
    const file=join(base,slug+".jl");
    const src=n<0?row.program:v[n];
    await Bun.write(file,src.trim()+"\n");
    files.push({slug,file});
  }
  save(join(base,"files.json"),files);
}
