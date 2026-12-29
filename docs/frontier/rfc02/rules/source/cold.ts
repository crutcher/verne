// Recheck the shared definition, then reduce representative exports
// again with AnTT's cache disabled. Compare the entire normal forms.
import { join, resolve } from "node:path";
import { cpSync, mkdtempSync } from "node:fs";
import { read, required } from "../common";

const work=required("EVAL_WORK"), antt=required("ANTT");
const scratch=mkdtempSync(join(work,"cold-"));
const src=resolve(import.meta.dir,"../../definition/src");
const fresh=join(scratch,"julia");
cpSync(src,join(fresh,"src"),{recursive:true});
cpSync(join(work,"book/julia/antt-project.json"),join(fresh,"antt-project.json"));
const check=(cwd:string,command:string,...args:string[])=>{
  const p=Bun.spawnSync(["nice","-n","19",antt,command,"--no-cache","-j","1",
      "--process-memory","4GiB",...args],{cwd,stderr:"inherit",stdout:"pipe"});
  if(p.exitCode!==0) throw Error(command+" failed in "+cwd);
  return p.stdout.toString();
};
console.log(check(fresh,"check","src"));
for (const [name,slug] of [["bounds","bounds1"],["fields","receiver9"],
                           ["next","index7"],["bind","binding1"],["extra","parent1"],
                           ["edge","alias7"],["late","late1"]]) {
  const input=join(work,name!,slug!), dir=join(scratch,slug!);
  cpSync(join(input,"src"),join(dir,"src"),{recursive:true});
  const project=JSON.parse(read(join(input,"antt-project.json")));
  project.mounts.julia=fresh;
  await Bun.write(join(dir,"antt-project.json"),JSON.stringify(project));
  const a=JSON.parse(read(join(input,"nf.json")));
  const out=check(dir,"nf","--whole","--step-limit","200000000000","src/Run.antt","answer");
  if (a.code!==0 || a.out!==out) throw Error("Replay changed for "+slug);
  console.log(slug,out.trim());
}
