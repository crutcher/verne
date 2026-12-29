// Run from the repository root. Each invocation gets new data and logs.
import { mkdtempSync } from "node:fs";
import { join, resolve } from "node:path";
import { required, rows } from "./common";

for (const key of ["EVAL_WORK","RC1","RC2","ANTT","VERNE","RATTLE","BOOK"])
  process.env[key]=resolve(required(key));
if (!(await rows()).length) throw Error("Empty book");
const dir = mkdtempSync(join(required("EVAL_WORK"),"rules-"));
console.error("Observations",dir);
delete process.env.UNTIL_UNWRITTEN;
delete process.env.EXPORT_PATHS;
delete process.env.VERNE_DEV;
delete process.env.JUDGE_ANYWAY;
delete process.env.PATIENCE;
function stage(name:string) {
  console.error("Starting",name);
  const p = Bun.spawnSync(["nice","-n","19","bun",join(import.meta.dir,name+".ts"),dir],{
    stdout:"inherit",stderr:"inherit",
    env:{...process.env,JULIA:required(name==="export"?"RC2":"RC1"),
      ...(name==="export"?{JUDGE_ANYWAY:"1",PATIENCE:"5000000"}:{})},
  });
  if (p.exitCode!==0) process.exitCode=1;
}
stage("direct");
stage("export");
stage("image");
stage("text");
stage("table");
