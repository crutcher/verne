// Check the modules imported by the runners, once for this run.
import { mkdirSync, writeFileSync } from "node:fs";
import { copy } from "../../evaluator/definition";
import { antt, project } from "../../evaluator/find";
import { work } from "./corpus";
const folder = work+"/checked";
const digest = copy(work+"/definition/src", folder+"/src");
console.log("definition",digest);
writeFileSync(folder+"/antt-project.json",project("julia"));
const cwd = work+"/verify";
mkdirSync(cwd+"/src",{recursive:true});
writeFileSync(cwd+"/antt-project.json",project("many",{julia:folder}));
writeFileSync(cwd+"/src/Lib.antt","pub mod Definition\n");
const used = ["State","Known","Types","Lists","Maps","Choice","Rows","Run","Step","Meaning","Driven","Names"];
writeFileSync(cwd+"/src/Definition.antt",used.map(m => "use julia."+m+" as "+m+"\n").join(""));
const check = Bun.spawnSync([antt(),"check","-j","1","--process-memory","3GiB","src/Definition.antt"],{cwd,stdout:"inherit",stderr:"inherit"});
if (!check.success) process.exit(1);
writeFileSync(work+"/checked.txt",digest+"\n");
