// Exclude process startup, loading, verification and test comparisons.
// Discard the entire pair if the one-minute load reaches 20.
import { readFileSync, appendFileSync } from "node:fs";
import { strict as check } from "node:assert";
const work = process.env.EVAL_WORK!;
const input = readFileSync(work+"/job");
const exe = process.argv[2];
const samples = +(process.env.SAMPLES??3);
const median = (xs:number[])=>xs.toSorted((a,b)=>a-b)[Math.floor(xs.length/2)];
const load = ()=>parseFloat(readFileSync("/proc/loadavg","utf8"));
let high=load(),low=high;
function observe() {
  const n=load();
  high=Math.max(n,high);
  low=Math.min(n,low);
  return high < 20;
}
async function measure(command:string[],suffix?:string) {
  if (!observe()) return;
  const p=Bun.spawn(command,{stdin:suffix?"pipe":"ignore",stdout:"pipe",stderr:"inherit"});
  if(suffix) {
    p.stdin.write(input);
    p.stdin.write(suffix+"\n");
    p.stdin.end();
  }
  const sampling=setInterval(observe,250);
  const out=await new Response(p.stdout).text();
  const exit=await p.exited;
  clearInterval(sampling);
  check.equal(exit,0);
  if (observe()) return out;
}
function save(label:string,data:unknown) {
  const row=JSON.stringify({label,low,high,data});
  console.log(row);
  appendFileSync(work+"/times.jsonl",row+"\n");
}

for (const opt of ["-O1","-O2"]) {
  const line=await measure([process.env.JULIA!,opt,"--startup-file=no","--threads=1","-C","x86-64",import.meta.dir+"/time.jl"]);
  if (!line) break;
  const batches=line.trim().split("\n").map(Number);
  check.equal(batches.length,16);
  for(const i of [0,1]) {
    const ns=batches.slice(8*i+1,8*i+8);
    save(opt,{i,ns,median:median(ns)});
  }
}

for (const i of [0,1]) {
  const results:number[][]=[];
  const modes=i===0?[2,3,7]:[2,3];
  for(let t=0;t<samples && observe();t++) {
    const times:number[]=[];
    // Rotate which interpreter runs first.
    for(let j=0;j<modes.length;j++) {
      const k=(j+t)%modes.length;
      const line=await measure([exe],i+" "+modes[k]);
      if(!line) break;
      const m=line.match(/^ns (\d+)\ndone (\d+) (\d+) (\d+) (\d+)\n([\s\S]+)$/);
      check(m,line);
      check.equal(Number(m[2]),[11841,1428][i]);
      check.equal(Number(m[3]),[[0,7637,7512],[0,460]][i][k]);
      check.equal(Number(m[4]),[2600,10][i]);
      check.equal(Number(m[5]),m[6].length);
      check.equal(m[6],["KEOICM\n","K\n"][i]);
      times[k]=Number(m[1]);
    }
    if(!observe()) break;
    check.equal(times.length,modes.length);
    results.push(times);
    save("native",{i,plain:times[0],fast:times[1],sumOnly:times[2]});
  }
  if(results.length) {
    const ns=modes.map((_,k)=>median(results.map(x=>x[k])));
    save("medians",{i,ns,ratio:ns[0]/ns[1]});
  }
}
if(observe()) {
  const rows=await measure([exe],"1 5");
  if(rows) {
    const groups = new Map<number,number[]>();
    for(const [,index,t] of rows.matchAll(/^guard (\d+) (\d+)$/gm)) {
      if(!groups.has(+index)) groups.set(+index,[]);
      groups.get(+index)!.push(Number(t)/20000);
    }
    check.equal(groups.size,8);
    for (const [i,ns] of groups) {
      check.equal(ns.length,5);
      save("guard "+i,{ns,median:median(ns)});
    }
  }
}
if(observe()) {
  const lines = await measure([exe],"0 4");
  if(lines) {
    const bins: Record<string,[number,number]>={};
    function add(key:string,ns:number) {
      const bin=bins[key]??=[0,0];
      bin[0]++;
      bin[1]+=ns;
    }
    check(lines.endsWith(" 2600 7\nKEOICM\n"));
    // Group descendants by the suspended growing frame. See the lowered
    // code in the generated ProgramImage, statements 12, 22-30 and 32-34.
    for(const row of lines.split("\n")) {
      const [tag,x,y]=row.split(" ");
      if(tag==="step") {
        const pc=Number(x);
        add(pc===30 || pc===34?"write":pc>=22&&pc<=29||pc===32||pc===33?"bytes":
            pc===12?"sum-call":"other",Number(y));
      } else if(tag==="view"||tag==="jump") add(tag,Number(x));
    }
    save("profile",bins);
  }
}
if (high>=20) console.log("Timing stopped at load",high);
