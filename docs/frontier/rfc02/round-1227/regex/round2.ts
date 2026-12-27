// Join the two independent measurements by ID. No estimate in the moves column.
import {existsSync,readFileSync} from "node:fs";
const W=process.env.EVAL_WORK!, dir=W+"/round2/", read=(f:string)=>readFileSync(f,"utf8");
const rows=read(import.meta.dir+"/results.tsv").trim().split("\n").slice(1).map(s=>s.split("\t"));
const sizes=new Map<string,number>(JSON.parse(read(dir+"sizes.json")).map((r:{id:string,n:number})=>[r.id,r.n]));
const ratios:number[]=[];
function imageSteps(id:string){
  const text=read(W+"/docs/project/src/"+id+"Image.antt").slice(-10000);
  const steps=Number(text.match(/(\d+) steps/)?.[1]);
  if(!steps)throw Error("no step count for "+id);
  return steps;
}
const times=new Map<string,number>();
const cut=new Set<string>(),ended=new Set<string>();
if(existsSync(dir+"log")){
  for(const line of read(dir+"log").split("\n")){
    const m=line.match(/ (D\d+) (?:deadline|end|slice) (\d+)$/);
    if(m)times.set(m[1],Number(m[2]));
    if(m&&line.includes(" deadline ")) cut.add(m[1]);
    if(m&&line.includes(" end ")) ended.add(m[1]);
    if(line.includes("failed")) throw Error(line);
  }
}
const count:Record<string,number>={}, totals:Record<string,number>={}, leaders:Record<string,number>={};
let n=0,majority=0,maxRx=0,maxDelta=0,equal=0,seconds=0;
const probes=["make_typealias","alignment","show_method_candidates"];
const patterns=new Map([
  ["5e282e2a3f2928283f3a283f3a5b5c2e65455d7c283f3c3d5c64295b66465d292e2a293f2924","real"],
  ["5e282e2a5b5e65665d5b5c2b5c2d5d29282e2a2924","complex"],
  ["5e282e2a3f2f29282f2e2a2924","rational"],["2f2b","path"]
]);
console.log("id\tname\tround\tverdict\tmoves\tbudget\tactive_s\timage_toy_steps\tprofile_toy_steps\talias_calls\talias_steps\talignment_steps\tcandidates_steps\tregex_steps\tmatches\tbiggest_of_three\tpatterns\tname_test_steps\tprior_prefix_moves\treason");
for(const [id,name,verdict,moves,budget,,,elapsed,,,,,reason] of rows){
  const f=dir+id, rerun=sizes.has(id);
  if(ended.has(id)&&!existsSync(f+".json")) throw Error("no verdict for "+id);
  const result=!rerun ? {verdict,moves,reason} : existsSync(f+".json") ? JSON.parse(read(f+".json")) :
    {verdict:cut.has(id)?"no answer":"pending",moves:"-",reason:cut.has(id)?"wall time":"awaiting report"};
  const ms=existsSync(f+".ms")?Number(read(f+".ms")):times.get(id);
  if(rerun)seconds+=Number(ms??0)/1000;
  const fields=[id,name,rerun?2:1,result.verdict,result.moves,rerun?20000000:budget,
    rerun?(ms===undefined?"-":(ms/1000).toFixed(2)):elapsed];
  count[result.verdict]=(count[result.verdict]??0)+1;
  if(rerun && existsSync(f+".counts") && existsSync(f+".queries")){
    const [title,steps,threw,calls,aliases,,,rx,matches]=read(f+".counts").trim().split("\t");
    const stacks=new Map(read(f+".stacks").trim().split("\n").map(s=>{const [k,,v]=s.split("\t");return [k,Number(v)] as const}));
    const got=(k:string)=>stacks.get(k)??0;
    const ref=JSON.parse(read(W+"/docs/rc2/"+id+"/result.json"));
    if(title!==id||threw!=="false"||ref.status!==0||readFileSync(f+".out").toString("hex")!==ref.stdout||
       readFileSync(f+".errtoy").toString("hex")!==ref.stderr||Number(steps)!==got("t001")||
       read(f+".queries").trim().split("\n").filter(Boolean).length!==Number(matches)) throw Error("profile discrepancy "+id);
    const delta=Number(steps)-sizes.get(id)!;
    if(!delta)equal++;
    maxDelta=Math.max(maxDelta,Math.abs(delta));
    const leader=probes.slice().sort((a,b)=>got(b)-got(a))[0];
    leaders[leader]=(leaders[leader]??0)+1;
    n++;majority+=Number(Number(aliases)*2>Number(steps));maxRx=Math.max(maxRx,Number(rx)/Number(steps));
    for(const [k,v] of Object.entries({steps,matches,rx,aliasCalls:calls,aliases,alignment:got("alignment"),
      candidates:got("show_method_candidates"),isconst:got("isconst"),isdeprecated:got("isdeprecated")}))totals[k]=(totals[k]??0)+Number(v);
    const kinds=new Map<string,number>();
    for(const line of read(f+".queries").trim().split("\n").filter(Boolean)){
      const key=patterns.get(line.split("\t")[0]);
      if(!key)throw Error("unknown pattern "+id);
      kinds.set(key,(kinds.get(key)??0)+1);
    }
    fields.push(sizes.get(id)!,steps,calls,aliases,got("alignment"),got("show_method_candidates"),rx,matches,leader,
      [...kinds].map(([k,v])=>k+"="+v).join(","),got("isconst")+got("isdeprecated"));
  }else fields.push(result.verdict==="right"?imageSteps(id):"-",...Array(10).fill("-"));
  if(result.verdict==="right")ratios.push(Number(result.moves)/Number(fields[7]));
  fields.push(verdict==="too long"?moves:"-",result.reason||"-");
  console.log(fields.join("\t"));
}
console.error(JSON.stringify({count,seconds,minRatio:Math.min(...ratios),maxRatio:Math.max(...ratios),n,equal,maxDelta,leaders,majority,maxRx,totals}));
