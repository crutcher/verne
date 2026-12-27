// Evaluate one entry of an exported Julia image. Keep the actual bytes for
// the second comparison, with a clean, unwrapped reference process.
import {existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {parse, judge, said, wanted} from "../../evaluator/answer";
import {marks, pack} from "../../evaluator/pack";
import {print, rootOf} from "../../evaluator/core";
import {evaluate} from "../../evaluator/evaluate";
import {antt, evaluator, project} from "../../evaluator/find";
import {checksum} from "../../evaluator/definition";

const [set,image,entry] = process.argv.slice(2);
if (!process.env.EVAL_WORK || !set || !image || !/^\w+$/.test(set+image)) throw Error("run.ts SET IMAGE [ENTRY]");
const work = resolve(process.env.EVAL_WORK), d = work + "/" + set;
const id = image + (entry ?? ""), index = Number(entry ?? 1) - 1;
if (!Number.isSafeInteger(index) || index < 0) throw Error("invalid entry");
const dir = d + "/eval/" + id, source = dir + "/src", base = work + "/definition";
const read = (f:string) => readFileSync(f,"utf8");
const hashes = checksum(base + "/src");
mkdirSync(source,{recursive:true});

// The yardstick runner is uniform. Reuse its host and comparison for the
// suite too. Select a zero-argument function by position in the calls list.
const program = {image, id, term:"answer"};
const path = d+"/project/src/"+image+"Image.antt";
const raw = read(path);
const local = d+"/project/src/Run"+image+".antt";
const template = existsSync(local) ? read(local) :
  read(work+"/docs/project/src/RunD0106.antt").replaceAll("D0106",image);
const chosen = template.replace("nth calls 0)", "nth calls "+index+")");
let budget = process.env.BUDGET;
// An optional per-program ceiling also applies to a queue already in flight.
const limits=work+"/caps.json";
if (existsSync(limits)) {
  const cap=JSON.parse(read(limits))[id];
  if (cap!=null) budget=String(Math.min(Number(budget||Infinity),Number(cap)));
}
if (budget && !/^[1-9][0-9]*$/.test(budget)) throw Error("invalid BUDGET");
const run = budget ? chosen.replace(/told \(play \d+ 0 /,"told (play "+budget+" 0 ") : chosen;
// AnTT rejects right-to-left text even in comments. Keep all cells intact.
const img = raw.replace(/(\}\),?  -- )".*$/gm,(_,prefix) => prefix+"String");
writeFileSync(source+"/"+image+"Image.antt",img);
writeFileSync(source+"/Run"+image+".antt",run);
writeFileSync(source+"/Lib.antt","pub mod "+image+"Image\npub mod Run"+image+"\npub mod Batch\n");
writeFileSync(dir+"/antt-project.json",project("many",{julia:base}));
const out = dir + "/" + hashes, tmp = out + "/" + id;
mkdirSync(out,{recursive:true});
const want = wanted(run,img,"answer");
const limit=Number(process.env.LIMIT ?? 255);
if (existsSync(dir+"/result.json")) renameSync(dir+"/result.json",dir+"/previous-"+Date.now()+".json");
writeFileSync(dir+"/request.json",JSON.stringify({budget:want.budget,limit,memo:!!process.env.MEMO,definition:hashes})+"\n");
if (entry && !want.note.includes("t"+String(index+1).padStart(3,"0"))) throw Error(want.note);
const time = print(antt(),dir,out,[program]);
console.log(id,time);
if (process.env.MEMO) {
  // Exact keys include the complete event list by identity. T requests
  // structural comparison, I uses identity. No entry answers for a new world.
  marks.set("julia.Globals.own","ITI");
  marks.set("julia.Globals.used_by","II");
  marks.set("julia.Globals.exported","ITI");
  marks.set("julia.Globals.source","IIIT");
  marks.set("julia.Bindings.said","IIT");
  marks.set("julia.Choice.is_below","ITT");
  marks.set("julia.Choice.removed","I");
  marks.set("julia.Choice.not_abstract","II");
}
pack(out+"/"+image+".core",rootOf(program),tmp+".pack",out+"/shared.core");
const r = evaluate(evaluator(),[tmp+".pack","--disable=0"],limit);
const s = said(parse(r.wire, JSON.parse(read(tmp+".pack.json")).ctors));
const result = judge(s,want);
console.log(id,result,Math.round(r.ns/1e9)+"s");
if (hashes !== checksum(base+"/src")) throw Error("definition changed while running");
writeFileSync(dir+"/result.json",JSON.stringify({...result,id,definition:hashes,budget:want.budget,ns:r.ns,code:s.code,end:s.end,
  stdout:s.out.toString("hex"),stderr:s.err.toString("hex")})+"\n");
