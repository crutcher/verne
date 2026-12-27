// Keep the first table as the membership list even after publishing a new one.
// The default is a read-only comparison. Only --resume starts measurements.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, renameSync } from "node:fs";
import { work } from "./corpus";
import { file } from "./draw";

const old = Bun.spawnSync(["git","show","f9f591656:docs/frontier/rfc02/round-1227/count-on-rc2/table.tsv"]);
assert(old.success);
const lines = (s:string)=>s.trimEnd().split("\n").slice(1).map(l=>l.split("\t"));
const before = lines(old.stdout.toString());
const pending=before.filter(r=>r[3]==="pending");
const late=before.filter(r=>r[3]==="no answer");
assert.equal(before.length,1163);
assert.equal(pending.length,119);
assert.equal(late.length,43);
assert(late.every(r=>r[5]==="no answer in 600 s"));
const args = process.argv.slice(2);
assert(args.every(x=>["--resume","--publish","--snapshot"].includes(x)));
const publish=args.includes("--publish"), resume=args.includes("--resume");
const snapshot=resume || args.includes("--snapshot");
assert(!(publish && args.includes("--snapshot")));
function run(script:string,...args:string[]) {
  const p=Bun.spawnSync([process.execPath,"docs/frontier/rfc02/round-1227/count-on-rc2/"+script+".ts",...args],
    {env:{...process.env,JUDGE_SECONDS:process.env.JUDGE_SECONDS??"86400"},stdout:"inherit",stderr:"inherit"});
  assert(p.success,script+" failed");
}
const home=(id:string)=>work+"/jobs/"+id;
const archive=work+"/round2-archive";
if (resume) {
  // Run only after all prior workers have exited. Keep any interrupted export
  // intact for inspection. Finished exports can go directly to measurement.
  assert(!process.env.DRAIN && !process.env.WAIT_FOR);
  assert.equal(file(work+"/checked.txt").trim(),"1b266524c246");
  mkdirSync(archive,{recursive:true});
  for (const [id] of [...pending,...late]) {
    const root=home(id);
    assert(!existsSync(root+"/evaluate"),id+" already evaluating");
    if (existsSync(root) && !existsSync(root+"/complete.json") && !existsSync(root+"/logs/"+id+".export"))
      renameSync(root,archive+"/"+id+"-partial-"+Date.now());
  }
  run("run","6");
  for (const [id] of pending) {
    const info = JSON.parse(file(home(id)+"/complete.json"));
    assert(info.log.startsWith("CANT ") || existsSync(home(id)+"/answer.json"));
  }
  // Timeout images were discarded in round one. Preserve the first attempt
  // and rebuild each from its untouched input. Never replace a judgment.
  for (const [id] of late) {
    if (existsSync(archive+"/"+id)) continue;
    const a=JSON.parse(file(home(id)+"/answer.json"));
    assert.equal(a.failed,"Error: no answer in 600 s");
    renameSync(home(id),archive+"/"+id);
  }
  run("run","6");
}
if (publish || snapshot) {
  for (const name of ["score","verify"]) run(name,...(publish ? ["--publish"] : []));
}
const dir = snapshot && !publish ? work : "docs/frontier/rfc02/round-1227/count-on-rc2";
const rows=lines(file(dir+"/table.tsv"));
assert.equal(rows.length,before.length);
const after=new Map(rows.map(r=>[r[0],r]));
for (const [i,b] of before.entries()) {
  const r=rows[i];
  for (const k of [0,1,10,11]) assert.equal(r[k],b[k]);
  if (!["pending","no answer"].includes(b[3])) assert.deepEqual(r,b);
}
const fresh=lines(file(dir+"/fresh200.tsv"));
const frozen=Bun.spawnSync(["git","show","f9f591656:docs/frontier/rfc02/round-1227/count-on-rc2/fresh200.tsv"]);
assert(frozen.success && frozen.stdout.toString()===file(dir+"/fresh200.tsv"));
function totals(label:string,group:string[][]) {
  const counts:Record<string,number>={};
  for (const r of group) {
    const k=r[3]==="pending" ? r[5] : r[3];
    counts[k]=(counts[k]??0)+1;
  }
  console.log(label,group.length,JSON.stringify(counts));
}
totals("first",pending.map(r=>after.get(r[0])!));
totals("second",late.map(r=>after.get(r[0])!));
totals("all",rows);
totals("previous hundred",rows.filter(r=>r[10]==="1"));
totals("fresh",fresh);
for (const verdict of ["differs","pending"]) {
  console.log(verdict,[...rows,...fresh].filter(r=>r[3]===verdict && r[5]!=="not run")
    .map(r=>r[0]+"/"+(r[6]||r[2])).join(" "));
}
