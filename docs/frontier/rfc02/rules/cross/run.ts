// A comparison that raises or stops is neither a success nor a finding.
// Retain every program, its prediction, its pair and the two observations.
import {mkdirSync, writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {flags, read, required, save} from "../common";
import {compositions,stock,type Trial} from "./stock";

const original=read(join(import.meta.dir,"../third/book.md")).split("\n")
  .filter(s=>s.startsWith("| ")).slice(1).map(s=>s.split(" | ")[0]!.slice(2).replaceAll("*",""));
const drawn=JSON.parse(read(join(import.meta.dir,"../third/entries.json"))).map((x:{slug:string})=>x.slug);
const names=[...original,...drawn];
if(new Set(names).size!==60 || names.join()!==stock.map(x=>x.slug).join()) throw Error("Check the stock against both books");
const key=(x:string,y:string)=>[x,y].sort().join("/");
const test=process.argv[2]??"all";
const work=resolve(required("EVAL_WORK"),"cross-"+test);
mkdirSync(work,{recursive:true});
const batch:Trial[]=[];
if(["all","save","smoke"].includes(test)) {
  const c=compositions();
  if(test==="smoke") {
    // Visit each stock entry in both roles wherever possible.
    const seen=new Set<string>();
    for(const t of c){
      if(!seen.has(t.a+"a")||!seen.has(t.b+"b")) batch.push(t);
      seen.add(t.a+"a"); seen.add(t.b+"b");
    }
  }else batch.push(...c);
}
for(const suite of ["control","arrays","numbers"]){
  if(test===suite || test==="all")batch.push(...(await import("./"+suite+".ts")).cases);
}
if(!batch.length)throw Error("Empty batch");
const groups=new Map<string,Trial[]>();
for(const t of batch){
  if(t.a===t.b||!names.includes(t.a)||!names.includes(t.b)||!/^[a-z0-9_]+$/.test(t.id)||!t.law)throw Error(t.id);
  const k=key(t.a,t.b);
  if(!groups.has(k))groups.set(k,[]);
  groups.get(k)!.push(t);
  writeFileSync(join(work,t.id+".jl"),t.body.trim()+"\n");
}
const ids=batch.map(t=>t.id);
if(new Set(ids).size!==ids.length)throw Error("Repeated program name");
save(join(work,"cases.json"),batch);
const list=join(work,"list"), result=join(work,"result.tsv");
writeFileSync(list,ids.join("\n")+"\n");
console.log(new Date(),work,ids.length,"programs",groups.size,"pairs");
if(process.argv.includes("--prepare"))process.exit(0);
if(!process.argv.includes("--summarize")){
  const p=Bun.spawnSync(["nice","-n","19",required("RC2"),...flags,join(import.meta.dir,"check.jl"),list,result],
    {cwd:work,stdout:"inherit",stderr:"inherit"});
  if(p.exitCode!==0)throw Error("Julia exited "+p.exitCode);
}
const states=new Map<string,string>();
for(const line of read(result).trimEnd().split("\n")){
  const [id,grade]=line.split("\t");
  if(!id || !grade || states.has(id))throw Error(line);
  states.set(id,grade);
}
if(Array.from(states.keys()).join()!==ids.join())throw Error("Incomplete run");
function counts(grades:string[]){
  return ["equal","different","error"].map(g=>grades.filter(v=>v===g).length);
}
const ledger=["first\tsecond\tequal\tdifferent\terror"];
for(const [i,a] of names.entries()) for(const b of names.slice(i+1)) {
  const tests=groups.get(key(a,b))??[];
  ledger.push([a,b,...counts(tests.map(t=>states.get(t.id)!))].join("\t"));
}
writeFileSync(join(work,"pairs.tsv"),ledger.join("\n")+"\n");
const outcomes=[...groups.values()].map(ts=>ts.map(t=>states.get(t.id)!));
console.log(new Date(),"equal, different, error",counts([...states.values()]),
  "pairs with differences",outcomes.filter(x=>x.includes("different")).length,
  "only errors",outcomes.filter(x=>x.every(y=>y==="error")).length);
