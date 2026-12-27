// Reuse the checked standalone terms. Change precisely the numeral supplied
// to play, leaving even other numerals of the same value alone.
import {readFileSync,writeFileSync,existsSync,mkdirSync} from "node:fs";
import {resolve} from "node:path";
import {marks,pack} from "../../evaluator/pack";
import {checksum} from "../../evaluator/definition";
import {parse,said,wanted,judge} from "../../evaluator/answer";
import {evaluator} from "../../evaluator/find";
const W=resolve(process.env.EVAL_WORK!), out=W+"/round2";
mkdirSync(out,{recursive:true});
const read=(p:string)=>readFileSync(p,"utf8");
const hash=checksum(W+"/definition/src");
if(hash!=="9014b2623946") throw Error("wrong definition");
const ids=read(import.meta.dir+"/results.tsv").trim().split("\n").map(x=>x.split("\t"))
  .filter(x=>["too long","no answer"].includes(x[2])).map(x=>x[0]);
if(ids.length!==37) throw Error("wrong selection");
const [mode,id]=process.argv.slice(2);
const prefix=out+"/"+id, src=W+"/docs/eval/"+id, base=src+"/"+hash;
if(mode==="pack"){
  if(!ids.includes(id)) throw Error(id);
  const old=JSON.parse(read(src+"/request.json"));
  if(old.definition!==hash) throw Error(id);
  const before=read(base+"/"+id+".core");
  const call='"many.Run'+id+'.play" (\\nat ';
  const target=call+old.budget+') (\\nat 0)';
  if(before.split(target).length!==2) throw Error("ambiguous budget "+target);
  writeFileSync(prefix+".core",before.replace(target,call+'20000000) (\\nat 0)'));
  marks.set("julia.Globals.own","ITI");
  marks.set("julia.Globals.used_by","II");
  marks.set("julia.Globals.exported","ITI");
  marks.set("julia.Globals.source","IIIT");
  marks.set("julia.Bindings.said","IIT");
  marks.set("julia.Choice.is_below","ITT");
  marks.set("julia.Choice.removed","I");
  marks.set("julia.Choice.not_abstract","II");
  pack(prefix+".core","many.Run"+id+".answer",prefix+".pack",base+"/shared.core");
  writeFileSync(prefix+".ready",hash);
} else if(mode==="judge"){
  const img=read(src+"/src/"+id+"Image.antt"),run=read(W+"/docs/project/src/Run"+id+".antt");
  const want=wanted(run,img,"answer");
  if(want.budget!==20000000||read(prefix+".ready")!==hash) throw Error(id);
  const wire=read(prefix+".wire");
  const r=said(parse(wire,JSON.parse(read(prefix+".pack.json")).ctors)), result=judge(r,want);
  const ref=JSON.parse(read(W+"/docs/rc2/"+id+"/result.json"));
  if(ref.status!==0)throw Error("bad reference");
  const streams=r.out.toString("hex")===ref.stdout&&r.err.toString("hex")===ref.stderr;
  const initial=ref.stdout.startsWith(r.out.toString("hex"))&&ref.stderr.startsWith(r.err.toString("hex"));
  if((result.verdict==="right"&&!streams)||!initial){result.verdict="differs";result.reason="fresh rc2 streams";}
  console.log(id,result.verdict,result.moves,result.reason);
  writeFileSync(prefix+".json",JSON.stringify({id,hash,...result,end:r.end,stdout:r.out.toString("hex"),stderr:r.err.toString("hex")})+"\n");
} else if(mode==="run"){
  const deadline=process.env.UNTIL ? Date.parse(process.env.UNTIL) : Infinity;
  if(!(deadline>Date.now())) throw Error("UNTIL must name a future date and time");
  const steps=(x:string)=>Number(read(W+"/docs/project/src/"+x+"Image.antt").slice(-10000).match(/(\d+) steps/)?.[1]??0);
  const ordered=ids.map(id=>({id,n:steps(id)})).sort((a,b)=>a.n-b.n);
  writeFileSync(out+"/sizes.json",JSON.stringify(ordered));
  const queue=ordered.map(r=>r.id).filter(x=>!existsSync(out+"/"+x+".json"));
  const start=Date.now(), paused:any[]=[];
  let packing=0;
  const delay=(n:number)=>Bun.sleep(n);
  function log(s:string){console.log(new Date().toISOString(),s)}
  async function part(slot:number){
    while(Date.now()<deadline){
      let job;
      if(queue.length){
        const x=queue.shift()!, f=out+"/"+x;
        while(packing>=2)await delay(100);
        if(!existsSync(f+".ready")){
          packing++;
          const p=Bun.spawn(["timeout","90","bun",import.meta.path,"pack",x],{stderr:"inherit"});
          const status=await p.exited;
          packing--;
          if(status!==0){log(x+" pack failed");continue}
        }
        if(Date.now()>=deadline)break;
        const p=Bun.spawn([evaluator(),f+".pack","--disable=0"],{stdout:Bun.file(f+".wire"),stderr:Bun.file(f+".err")});
        job={p,x,t:0};
      }else if(paused.length){
        job=paused.shift();
        job.p.kill("SIGCONT");
      }else return;
      const {p,x}=job, t=Date.now();
      log(slot+" "+x+" run "+job.t);
      const code=await Promise.race([p.exited,delay(Math.min(90000,Math.max(1,deadline-t))).then(()=>"pause")]);
      job.t+=Date.now()-t;
      if(code==="pause"&&p.exitCode==null){
        p.kill("SIGSTOP");paused.push(job);log(x+" slice "+job.t);continue;
      }
      if((await p.exited)!==0){log(x+" failed");continue}
      writeFileSync(out+"/"+x+".ms",String(job.t));
      const j=Bun.spawn(["timeout","40","bun",import.meta.path,"judge",x],{stdout:"inherit",stderr:"inherit"});
      if((await j.exited)!==0){log(x+" judge failed");continue}
      log(x+" end "+job.t);
    }
  }
  await Promise.all(Array.from({length:8},(_,i)=>part(i)));
  for(const job of paused){job.p.kill("SIGKILL");await job.p.exited;log(job.x+" deadline "+job.t)}
}else throw Error("full.ts run | pack ID | judge ID");
