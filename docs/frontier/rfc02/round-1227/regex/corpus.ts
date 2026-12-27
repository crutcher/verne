// Select by the actual export failure. The word regex also occurs in
// two documentation names which have unrelated outcomes.
import {copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {checksum} from "../../evaluator/definition";

if (!process.env.EVAL_WORK) throw Error("Set EVAL_WORK");
const work = resolve(process.env.EVAL_WORK), root = resolve(import.meta.dir, "../../../../..");
const read = (path:string) => readFileSync(path,"utf8");
const json = (path:string) => JSON.parse(read(path));
const rows = read(import.meta.dir+"/given/images.tsv").trimEnd().split("\n")
  .map(l=>l.split("\t")).filter(l=>l.includes("the shapes have no place for an object of type Regex"));
if (rows.length!==52 || new Set(rows.map(r=>r[1])).size!==52) throw Error("expected 52 unique IDs");
const [action, ...args] = process.argv.slice(2);
const docs = work+"/docs", suite = work+"/suite";
if (action === "inputs") {
  const folder = args[0] ?? "/opt/verne-yardstick/images/all442";
  const names = json(folder+"/names.json");
  mkdirSync(docs+"/in",{recursive:true});
  for (const [,id,name] of rows) {
    if (names[id] !== name) throw Error(id+" is now "+names[id]);
    copyFileSync(folder+"/in/"+id+".in",docs+"/in/"+id+".in");
  }
  writeFileSync(docs+"/names.json",JSON.stringify(Object.fromEntries(rows.map(r=>[r[1],r[2]])))+"\n");
  console.log(rows.map(r=>r[1]).join(" "));
  process.exit(0);
}

const current = checksum(work+"/definition/src");
const julia = process.env.JULIA2 ?? process.env.HOME + "/.local/opt/julia-1.14.0-rc2/bin/julia";
function reference(d:string,id:string,command:string[]) {
  const dir = d+"/rc2/"+id;
  mkdirSync(dir,{recursive:true});
  const r = Bun.spawnSync([julia,"-O1","--startup-file=no","--threads=1","-C","x86-64",...command],
    {cwd:dir, stdout:"pipe", stderr:"pipe", timeout:55000,env:{...process.env,OPENBLAS_NUM_THREADS:"1",JULIA_NUM_GC_THREADS:"1"}});
  if (!r.success) throw Error(id+" rc2 exit "+r.exitCode+" "+r.stderr.toString().slice(0,120));
  writeFileSync(dir+"/result.json",JSON.stringify({status:r.exitCode,stdout:r.stdout.toString("hex"),stderr:r.stderr.toString("hex")})+"\n");
}
const tests = ["Smoke",...Array.from({length:10},(_,i)=>"Random"+(i+1))];
if (action === "replay") {
  const selected = args.length ? args : [...rows.map(r=>r[1]!),...tests];
  for (const id of selected) {
    if (rows.some(r=>r[1]===id)) {
      reference(docs,id,[root+"/docs/frontier/rfc02/yardstick/show_inputs.jl",docs+"/in/"+id+".in"]);
    } else if (tests.includes(id)) {
      const [file,n] = id === "Smoke" ? [import.meta.dir+"/Smoke.jl","001"] : [suite+"/Random.jl",id.slice(6).padStart(3,"0")];
      reference(suite,id,["-e","include(ARGS[1]); t"+n+"()",file]);
    } else throw Error("unknown input "+id);
    console.log(id);
  }
  process.exit(0);
}

function compare(d:string,id:string) {
  const dir = d+"/eval/"+id, ref = d+"/rc2/"+id+"/result.json";
  if (!existsSync(dir+"/result.json")) {
    const log = d+"/logs/"+id+".export";
    if (existsSync(log) && read(log).startsWith("CANT")) return ["unexported","",read(log).split("\n")[0].slice(5)];
    const p = work+"/"+id+".log";
    if (existsSync(p)) {
      const why = read(p).match(/^error: (.*)$/m)?.[1];
      if (why) return ["no answer","",why.slice(0,140)];
      const exit=work+"/"+id+".exit";
      if (existsSync(exit) && read(exit).trim()==="124") return ["no answer","","runner timed out in 293 s"];
    }
    return ["pending","",""];
  }
  const run = json(dir+"/result.json");
  if (run.definition !== current) return ["old",run.moves,run.definition];
  if (!existsSync(ref)) return ["pending rc2",run.moves,run.verdict];
  const rc2 = json(ref);
  if (["stops","too long"].includes(run.verdict) && rc2.stdout.startsWith(run.stdout) && rc2.stderr.startsWith(run.stderr))
    return [run.verdict,run.moves,run.reason];
  const diff = ["stdout","stderr"].filter(k=>run[k]!==rc2[k]);
  if (run.verdict !== "right" || run.code !== 1 || rc2.status !== 0 || diff.length)
    return ["differs",run.moves,run.reason || diff.join(",") || run.end];
  return ["right",run.moves,""];
}
if (action !== "table") throw Error("corpus.ts inputs | replay [ID ...] | table");
const totals:Record<string,number> = {};
const lines = ["id\tname\tverdict\tmoves\tbudget\tmemo\tlimit_s\tseconds\tout_bytes\terr_bytes\trc2_out\trc2_err\treason"];
const bytes = (r:any, key:string) => r ? r[key].length / 2 : "-";
let references=0, elapsed=0;
for (const [,id,name] of rows) {
  const result = compare(docs,id!);
  const readResult = (which:string) => {
    const path=docs+"/"+which+"/"+id+"/result.json";
    return existsSync(path)?json(path):undefined;
  };
  const request=docs+"/eval/"+id+"/request.json";
  const opts=existsSync(request)?json(request):undefined;
  const run=readResult("eval"), ref=readResult("rc2");
  if (ref) references++;
  if (run) elapsed+=run.ns;
  if (run && run.budget!==undefined && opts && opts.budget!==run.budget) throw Error("stale run "+id);
  lines.push([id,name,result[0],result[1]||"-",opts?.budget??"-",opts?Number(opts.memo):"-",opts?.limit??"-",run?(run.ns/1e9).toFixed(2):"-",
    bytes(run,"stdout"),bytes(run,"stderr"),bytes(ref,"stdout"),bytes(ref,"stderr"),
    result[2]||"-"].join("\t"));
  totals[result[0]] = (totals[result[0]]??0)+1;
}
console.log(references,"reference programs,",Math.round(elapsed/1e9),"s in completed evaluations");
writeFileSync(work+"/results.tsv",lines.join("\n")+"\n");
console.log(current,totals);

let hits=0, misses=0, errors=0, total=0;
const checks = ["program\tverdict\tmoves\thits\tmisses\tindex_errors"];
for (const id of tests) {
  const [status,moves] = compare(suite,id);
  const start=[hits,misses,errors];
  if (status==="right" && id!=="Smoke") {
    const stream = Buffer.from(json(suite+"/eval/"+id+"/result.json").stdout,"hex");
    let cursor=0;
    const get = () => {
      if (cursor>=stream.length) throw Error(id+" truncated");
      return stream[cursor++]!;
    };
    for (let n=0;n<50;n++) {
      const tag=get();
      if (tag===0) misses++;
      else if (tag===2) { errors++; get(); }
      else if (tag===1) {
        hits++;
        const groups=get();
        for (let j=0;j<=groups;j++) if (get()) {const size=get(); cursor+=size;}
      } else throw Error(id+" bad match tag "+tag);
      total++;
    }
    if (cursor!==stream.length) throw Error(id+" invalid result length");
  }
  checks.push([id,status,moves,hits-start[0],misses-start[1],errors-start[2]].join("\t"));
}
writeFileSync(work+"/suite.tsv",checks.join("\n")+"\n");
console.log({hits,misses,errors,total});
