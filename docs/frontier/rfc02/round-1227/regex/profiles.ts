// Run small batches on one Julia thread. Keep every completed case if a
// batch exceeds its time allowance, and give its first missing case a turn.
import {readFileSync,existsSync} from "node:fs";
const work=process.env.EVAL_WORK!+"/round2/";
const sizes:{id:string,n:number}[]=JSON.parse(readFileSync(work+"sizes.json","utf8"));
const done=(id:string)=>existsSync(work+id+".queries")&&existsSync(work+id+".counts")&&
  readFileSync(work+id+".errtoy").toString("hex")===JSON.parse(readFileSync(work+"../../../rc2/"+id+"/result.json","utf8")).stderr;
const pending=sizes.filter(x=>!done(x.id));
const which=import.meta.dir;
while(pending.length){
  const jobs:string[]=[];
  let total=0;
  for(const p of pending){
    if(jobs.length && total+p.n>16e6) break;
    total+=p.n; jobs.push(p.id);
  }
  const r=Bun.spawnSync(["timeout","115",which+"/rc2.ts","-C","x86-64",which+"/stacks.jl",...jobs],
    {stdout:"inherit",stderr:"inherit"});
  if(!done(jobs[0])) throw Error(jobs[0]+" failed "+r.exitCode);
  while(pending.length&&done(pending[0].id))pending.shift();
}
