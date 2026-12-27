// Check the substitution argument in a separate project. This avoids
// adding the argument to the fingerprint of the tested definition.
import {mkdirSync,writeFileSync,copyFileSync} from "node:fs";
import {project,antt} from "../../evaluator/find";
const W=process.env.EVAL_WORK!, dest=W+"/round2/proof";
mkdirSync(dest+"/src",{recursive:true});
writeFileSync(dest+"/antt-project.json",project("proof",{julia:W+"/definition"}));
writeFileSync(dest+"/src/Lib.antt","pub mod Replacement\n");
copyFileSync(import.meta.dir+"/src/Replacement.antt", dest+"/src/Replacement.antt");
const flags=process.argv.includes("--no-cache")?["--no-cache"]:[];
for(const cwd of [W+"/definition",dest]){
  const p=Bun.spawnSync(["timeout","115",antt(),"check",...flags,"-j","1","--process-memory","1536MiB","src"],
    {cwd,stdout:"inherit",stderr:"inherit"});
  if(!p.success)throw Error(cwd+" failed "+p.exitCode);
}
