// Use an empty EVAL_WORK. Each worker gets a separate AnTT project.
// Proof runs share no generated modules between projects.
import { join, resolve } from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import { prepare } from "../../from-text/project";
import { trials } from "./compact";
import { required } from "../common";

const root=resolve(required("EVAL_WORK")), main=resolve(required("MAIN"));
process.env.JULIA=required("RC1");
process.env.BOOK=join(main,"tools/typescript/lib/rules_table.ts");
const here=import.meta.dir;
const plans=[
  ["book"], ["cases"], ["more","scope","struct","type","rest","unpack"],
  ["extra","parent","named","splat","update"],
  ["edge","finally","catch","alias","ratio"],
  ["next","index","loop","closure","broadcast"],
  ["cross","keyword","specific","dot"],
  ["bind","binding"],
  ["bounds","bounds"],
  ["paired","mutable","pattern"],
  ["fields","receiver"],
  ["views","view"],
  ["values","value"],
  ["parameters","parameter"],
  ["late","late"]
];
const run=(file:string, args:string[], env:Record<string,string>={})=>{
  const p=Bun.spawnSync(["nice","-n","19","bun",join(here,file+".ts"),...args],
    {env:{...process.env,...env},stdout:"inherit",stderr:"inherit"});
  if (p.exitCode!==0) throw Error(file+" failed");
};
function observe(name:string,dir:string) {
  const env=name==="book"?{}:{BOOK:join(dir,"files.json")};
  run("../direct",[dir],env);
  run("../export",[dir],{...env,JULIA:required("RC2"),JUDGE_ANYWAY:"1",PATIENCE:"5000000"});
  run("../image",[dir],env);
}

// Reproduce the disagreements without rerunning the entire suite.
// Print the small table without touching the checked-in reports.
if (process.argv.includes("--focus")) {
  const dir=join(root,"focus");
  if (existsSync(dir)) throw Error("Use a fresh directory");
  run("cases",["focus","index7","bounds1","bounds2","bounds9","binding1","value1",
    "parent1","parent3","receiver9","receiver11"]);
  observe("focus",dir);
  run("check",[dir],{BOOK:join(dir,"files.json")});
  run("table",["--focus"]);
  process.exit(0);
}
const verify=process.argv.includes("--verify");
if (verify) {
  run("cold",[]);
  run("recheck",plans.map(p=>p[0]!).filter(name=>name!=="views"));
  run("recheck",["views"]);
  run("recheck",["--compact",...Object.keys(trials)]);
  process.exit(0);
}
{
  if (plans.some(([name])=>existsSync(join(root,name!)))) throw Error("Use a fresh directory");
  mkdirSync(root,{recursive:true});
  run("scan",[main]);
  for (const [name,...groups] of plans) {
    const dir=join(root,name!);
    mkdirSync(dir);
    if (name!=="book") run("cases",name==="cases"?[]:[name!,...groups]);
    observe(name!,dir);
  }
}
const project=prepare(false,true);
const views=prepare(false,true,false,true);
console.error("Checking with fresh project",project);
for (const [name,...groups] of plans) {
  const dir=join(root,name!);
  const env=name==="book"?{}:{BOOK:join(dir,"files.json")};
  const sets=name==="cases"?["lot.*","vector.*|tuple.*|method.*"]:
    name==="book"?[".*"]:[groups.map(g=>g+".*").join("|")];
  for (const filter of sets) run("check",[dir,filter],{...env,PROJECT:name==="views"?views:project});
}
const compact=prepare(false,true,true);
for (const [name,filter] of Object.entries(trials)) {
  const dir=join(root,name);
  const input=name==="book"?process.env.BOOK!:join(dir,"files.json");
  run("check",[dir,filter,"compact"],{BOOK:input,PROJECT:compact});
}
run("table",[]);
