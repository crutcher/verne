// Read raw runs only. Count an error by its exception type and preceding
// stdout. Never equate two missing observations.
import { inTrial } from "./compact";
import { existsSync, writeFileSync } from "node:fs";
import { join, basename } from "node:path";
import { read, rows, required, type Row } from "../common";
import { grade } from "../table";

import { host, replay, same, show, stop, type Sight } from "./sight";

const root=required("EVAL_WORK"), book=required("BOOK");
const entries=[];
const small:string[]=[];
const focus=process.argv.includes("--focus");
for (const dir of focus?["focus"]:["book","cases","more","extra","edge","next","cross","bind","bounds","paired","fields","views","late","values","parameters"]) {
  const base=join(root,dir);
  process.env.BOOK=dir==="book"?book:join(base,"files.json");
  if (!existsSync(process.env.BOOK)) continue;
  for (const r of await rows()) {
    const get=(n:string)=>{
      const p=join(base,r.slug,n+".json");
      return existsSync(p)?JSON.parse(read(p)):null;
    };
    const [ref,a,b]=["rc2","recursion","machine"].map(n=>host(get(n)));
    const verdict=(x:any):Sight=>x?.verdict==="equal" || (x?.verdict==="equal_before_report" && x.caught)?
      {out:x.out,caught:x.caught}:stop(x?.stage==="limit"?(x.verdict==="unproved"?"search limit":x.verdict):x?.stage?.replace("refused_","")??"missing");
    const txt=verdict(get("text"));
    if (inTrial(dir,r.slug)) {
      const y=verdict(get("compact"));
      if (!y.stop && !txt.stop && !same(y,txt)) console.log("library disagreement",r.slug);
      small.push("| "+r.slug+" | "+show(txt).trim()+" | "+show(y).trim()+" |");
    }
    const image=get("export"), lower=get("lower");
    const ir=!lower?stop("pending"):lower.code!==0 || /^CANT /m.test(lower.err)?stop("lowering"):
      image?.code!==0 || !/\b0 programs left out\b/.test(image.out)?stop("export"):replay(get("nf"));
    const group=dir==="book"?"rules":r.slug.replace(/\d+$/,"");
    const seen=[ref,txt,ir,a,b].filter(p=>!p.stop);
    if (seen.some(p=>!same(p,seen[0]!)))
      console.log("delta",r.slug,...[ref,txt,ir,a,b].map(show));
    entries.push({r,group,ref,txt,ir,a,b});
  }
}
for (const title of ["TABLE","SAMPLE","VARIATIONS"]) {
  const list=entries.filter(({group:g})=>title==="TABLE"?g==="rules":title==="SAMPLE"?g==="lot":g!=="rules"&&g!=="lot");
  if (!list.length) continue;
  const line=(xs:string[])=>"| "+xs.map(x=>x.replaceAll("|","&#124;")).join(" | ")+" |\n";
  let out="# "+({TABLE:"The thirty rules from source",SAMPLE:"Forty files drawn before the run",VARIATIONS:"Small changes to the programs"}[title])+"\n\n";
  out+="Read a cell as stdout with one final LF suppressed. ∅ means successful completion with no output. A throw records stdout and the exception type before the host prints its diagnostic. A stop claims no answer. A checker limit leaves the result open. The mark ! means outside the rulebook. A syntax diagnostic only identifies the host message. See [the protocol](README.md).\n\n";
  const count=(xs:typeof entries)=>["txt","ir","a","b"].map(k=>xs.filter(e=>!e[k].stop).length);
  for (const group of new Set(list.map(e=>e.group))) {
    const xs=list.filter(e=>e.group===group), totals=count(xs);
    const both=xs.filter(e=>![e.txt,e.ir,e.a,e.b].some(x=>x.stop));
    console.log(group,xs.length,totals.join(" "),both.length,"all finish");
    out+="## "+group+"\n\nOf "+xs.length+", "+totals[0]+" finish from text, "+totals[1]+" on rc2 code, "+totals[2]+" by recursion and "+totals[3]+" by machine. All four finish on "+both.length+".\n\n";
    const rules=group==="rules";
    const head=[rules?"Rule":group==="lot"?"File":"Case",...(rules?["Book"]:[]),"Text","On rc2 code","Recursion","Machine","rc2"];
    out+=line(head)+line(head.map(()=>"---"));
    for (const {r,txt,ir,a,b,ref} of xs) {
      const cell=(o:Sight)=>((rules&&!o.stop&&grade(r,o)==="!")?"! ":"")+show(o).trim();
      out+=line([group==="lot"?basename(r.file):r.slug,...(rules?[r.verdict==="free"?"free":show({out:r.answer+"\n"})]:[]),...[txt,ir,a,b,ref].map(cell)]);
    }
    out+="\n";
  }
  if (focus) { console.log(out); continue; }
  writeFileSync(join(import.meta.dir,title+".md"),out.trimEnd()+"\n");
}
if (small.length) writeFileSync(join(import.meta.dir,"COMPACT.md"),
  ["# Cost of the library", "",
    "Both columns start from source. Each uses one fixed library for all rows. Only the first column enters the main tables. The second drops most collections and other unrelated calls from the seed. A stop can reflect a missing method or name as well as a proof budget.","",
    "| Program | Full seed | Small seed |","|---|---|---|",...small,""].join("\n"));
