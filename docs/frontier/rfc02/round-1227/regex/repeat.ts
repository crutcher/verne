// A replay uses a new scratch directory. It never replaces the evidence
// from a previous run. The checked terms and rc2 streams are read-only.
import {mkdirSync,symlinkSync,mkdtempSync} from "node:fs";
import {resolve} from "node:path";
const base=resolve(process.env.EVAL_WORK!);
const work=mkdtempSync(base+"/rerun-");
for(const item of ["docs","definition"])symlinkSync(base+"/"+item,work+"/"+item);
mkdirSync(work+"/round2");
console.error("Run directory",work);
const env={...process.env,EVAL_WORK:work};
for(const [name,...args] of [["full","run"],["profiles"],["subjects"],["round2"]]){
  const log=work+"/round2/"+(name==="full"?"log":name+".log");
  const p=Bun.spawnSync(["bun",import.meta.dir+"/"+name+".ts",...args],{
    env,stdout:name==="round2"?"inherit":Bun.file(log),stderr:"inherit"});
  if(!p.success)throw Error(name+" failed. See "+log);
}
