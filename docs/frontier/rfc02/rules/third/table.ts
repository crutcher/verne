// Print only completed observations as answers. A proof goal that failed
// to check is not evidence of a different outcome.
import { join } from "node:path";
import { existsSync, writeFileSync } from "node:fs";
import { read, required, rows, save } from "../common";
import { snapshots } from "./snapshots";
import { host, replay, same, show, stop, type Sight } from "../source/sight";

const root=required("EVAL_WORK"), book=required("BOOK");
const partial=process.argv.includes("--partial");
const groups=process.argv.includes("--pair")?[]:["book","original","first","second","third"];
if (existsSync(join(root,"focus","files.json"))) groups.push("focus");
if (existsSync(join(root,"params","files.json"))) groups.push("params");
if (existsSync(join(root,"methods","files.json"))) groups.push("methods");
if (existsSync(join(root,"iterators","files.json"))) groups.push("iterators");
if (existsSync(join(root,"sizes","files.json"))) groups.push("sizes");
if (existsSync(join(root,"marks","files.json"))) groups.push("marks");
if (existsSync(join(root,"prefixes","files.json"))) groups.push("prefixes");
const labels=["Text","Replay","rc2","Verne recursion","Verne machine"];
const text=(x:any):Sight=>x?.verdict==="equal" || (x?.verdict==="equal_before_report" && x.caught)?
  {out:x.out,caught:x.caught}:stop(x?.stage==="limit"?x.verdict:x?.stage?.replace("refused_","")??"pending");
const entries=[];
for (const dir of groups) {
  const base=join(root,dir);
  process.env.BOOK=dir==="book"?book:join(base,"files.json");
  const page=["| File | "+labels.join(" | ")+" |","|---|---|---|---|---|---|"];
  const counts=labels.map(()=>0);
  const list=await rows();
  for(const r of list) {
    const get=(n:string)=>{
      const p=join(base,r.slug,n+".json");
      return existsSync(p)?JSON.parse(read(p)):null;
    };
    const [ref,a,b]=["rc2","recursion","machine"].map(n=>host(get(n)));
    const results=snapshots.map(k=>[k,text(get(k))] as const);
    const [seed,txt]=results.find(x=>!x[1].stop)??results[0]!;
    for (const [key,value] of results) {
      if(!value.stop && !same(value,txt))throw Error("Conflicting source answers for "+r.slug+" in "+seed+" and "+key);
    }
    const image=get("export"), lower=get("lower");
    const ir=!lower?stop("pending"):lower.code!==0 || /^CANT /m.test(lower.err)?stop("lowering"):
      image?.code!==0 || !/\b0 programs left out\b/.test(image.out)?stop("export"):replay(get("nf"));
    if (!partial) {
      const source=join(base,r.slug,"input.jl");
      if (read(source)!==read(r.file)) throw Error("Source changed for "+r.slug);
      if (image?.out.includes(" 0 programs left out")) {
        const file=join(base,r.slug,"src",r.id+"Image.antt");
        if (!read(file).split("\n",1)[0]!.includes("1.14.0-rc2")) throw Error("Check Julia version "+r.slug);
        if (get("nf")?.code!==0) throw Error("Incomplete replay "+r.slug);
      }
      if (lower?.code===124 || ref!.stop || [a!,b!].some(x=>x.stop?.startsWith("exit "))) throw Error("Inspect direct run "+r.slug);
    }
    const all=[txt,ir,ref!,a!,b!];
    if (!partial && (all.some(x=>x.stop==="pending" || x.stop==="unclassified error" || x.stop==="missing" || x.stop==="no replay")||
        (image && image.code!==0))) throw Error("Check "+r.slug);
    const seen=[...all,...results.slice(1).map(x=>x[1])].filter(x=>!x.stop);
    const different=seen.some(x=>!same(x,seen[0]!));
    if(different) console.log("delta",r.slug,...all.map(show));
    const cells=all.map((o,i)=>{
      if(!o.stop)counts[i]!++;
      return (i===0 && seed!=="text"?"("+seed+") ":"")+show(o).trim().replaceAll("|","\\|");
    });
    entries.push({dir,file:r.slug,seed,all,different});
    page.push("| "+(different?"**"+r.slug+"**":r.slug)+" | "+cells.join(" | ")+" |");
  }
  console.log(dir,list.length,...counts);
  if(!partial && !process.argv.includes("--pair"))writeFileSync(join(import.meta.dir,dir+".md"),
    "# "+dir+"\n\nCompleted out of "+list.length+", in column order — "+counts.join(", ")+".\n\n"+page.join("\n")+"\n");
}
save(join(root,"sights.json"),entries);
