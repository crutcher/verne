// Compare actual bytes and returned integers with Julia. The runner
// compares full states, counts, views and output prefixes internally.
import { strict as check } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { methods } from "../melt-rattle/examples";
import { budgets } from "./budgets";
const w = process.env.EVAL_WORK!;
const exe = process.argv[2];
const job = readFileSync(w+"/job");
const julia = [process.env.JULIA!,"-O1","--startup-file=no","--threads=1","-C","x86-64"];
check.equal(methods[0][0],"s");

function reference(i:number) {
  const code = i===2?'include("change.jl")':`(include("program.jl"); t00${i+1}())`;
  const p = Bun.spawnSync([...julia,"-e",`println(stderr, ${code})`],{cwd:import.meta.dir});
  check(p.success,p.stderr.toString());
  check(/^\d+\n$/.test(p.stderr.toString()),p.stderr.toString());
  return {bytes:p.stdout,result:Number(p.stderr)};
}

for (const [i,mode,label,end,skipped] of [
  [0,6,"sum",11841,7512],
  [0,1,"loop",11841,7637],
  [1,1,"eight",1428,460],
  [2,1,"change",264,253],
] as const) {
  const ref=reference(i);
  const stops=budgets(end,i===0);
  check.equal(stops.length,end+2);
  check.equal(new Set(stops).size,stops.length);
  check(stops.every(b=>Number.isInteger(b) && b>=0 && b<=end+1));
  const request=[i,mode,stops.length,...stops].join(" ")+"\n";
  writeFileSync(w+"/"+label+".stops",request);
  const p=Bun.spawnSync([exe],{stdin:Buffer.concat([job,Buffer.from(request)]),stderr:"inherit"});
  writeFileSync(w+"/"+label+".out",p.stdout);
  check(p.success,label+" failed at "+p.stdout.toString().slice(-400));
  let out=p.stdout;
  function line() {
    const pos=out.indexOf(10);
    check(pos>=0);
    const value=out.subarray(0,pos).toString();
    out=out.subarray(pos+1);
    return value;
  }
  function done(k:number) {
    check.equal(line(),`done ${end} ${k} ${ref.result} ${ref.bytes.length}`);
    check(out.subarray(0,ref.bytes.length).equals(ref.bytes),"different output");
    out=out.subarray(ref.bytes.length);
  }
  done(0);
  const hits:number[][]=[], misses:number[][]=[];
  while(!out.subarray(0,5).equals(Buffer.from("done "))) {
    const [tag,...data]=line().split(" ");
    check(tag==="miss"||tag==="hit");
    (tag==="miss"?misses:hits).push(data.map(Number));
  }
  done(skipped);
  check.equal(line(),"matched "+stops.length);
  check.equal(out.length,0);
  check.equal(hits.reduce((s,x)=>s+x[2],0),skipped);
  check(hits.every(([index,,k,world,,visits])=>index<methods.length && k>0 && world===374 && visits>0));
  if(i===0) {
    const sums=hits.filter(x=>x[0]===0);
    check.equal(sums.length,24);
    sums.forEach((x,j)=>check.equal(x[2],24*(j+1)+13));
    const comparisons=hits.filter(x=>x[0]!==0);
    check.equal(comparisons.length,mode===6?0:25);
    check(comparisons.every(([id,,k])=>methods[id][0]===">" && k===5));
  }
  if(i===1) {
    check.equal(hits.length,methods.length);
    check.equal(new Set(hits.map(x=>x[0])).size,methods.length);
    console.log("Entry visits",hits.map(([index,,,,,n])=>methods[index][0]+" "+n).join(", "));
  }
  if(i===2) {
    // Same singleton function, pc 1 both times. The new frame still
    // has to reach the old guard. The definition has advanced two events.
    check.equal(hits.length,1);
    check.equal(hits[0][0],0);
    check.equal(misses.length,1);
    check.equal(misses[0][0],0);
    check.equal(misses[0][2],376);
    check(misses[0][1]>hits[0][1]);
    check.equal(hits[0][4],0);
    check.equal(misses[0][3],1);
  } else check.equal(misses.length,0);
  console.log(label,"output",JSON.stringify(ref.bytes.toString()),"return",ref.result,
    "moves",skipped+"/"+end,"hits",hits.length,"misses",misses.length,"stops",stops.length);
}
