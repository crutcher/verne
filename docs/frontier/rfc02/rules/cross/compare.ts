// A fresh directory keeps an old proof or image from answering a new question.
// The text conjectures are independent of what the other processes return.
import {existsSync,mkdtempSync} from "node:fs";
import {join} from "node:path";
import {required} from "../common";

const work=mkdtempSync(join(required("EVAL_WORK"),"comparison-"));
const group=join(work,"witness");
console.log(work);
process.env.EVAL_WORK=work;
process.env.BOOK=join(group,"files.json");
delete process.env.PROJECT;
process.env.EXPORT_SECONDS??="600";
process.env.NF_SECONDS??="700";
function step(file:string,...args:string[]){
  const r=Bun.spawnSync(["nice","-n","19","bun",join(import.meta.dir,file+".ts"),...args],
    {env:{...process.env},stdout:"inherit",stderr:"inherit"});
  if(r.exitCode!==0)throw Error(file+" failed");
}
const names=process.argv.slice(2);
step("witness",...(names.length?names:["core_chain","core_saved"]));
if(!existsSync(join(group,"files.json")))throw Error("No fresh witness manifest");
process.env.JULIA=required("RC1");
step("source");
step("../direct",group);
process.env.JULIA=required("RC2");
step("../export",group);
step("../image",group);
step("results","witness");
