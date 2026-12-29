// Recheck the shared definition, then reduce representative exports
// again with AnTT's cache disabled. Compare the entire normal forms.
import { join, resolve } from "node:path";
import { cpSync, mkdtempSync } from "node:fs";
import { read, required } from "../common";

const work=required("EVAL_WORK"), antt=required("ANTT");
const isCross=process.argv.includes("--cross");
const scratch=mkdtempSync(join(work,"cold-"));
const src=resolve(import.meta.dir,"../../definition/src");
const fresh=join(scratch,"julia");
cpSync(src,join(fresh,"src"),{recursive:true});
cpSync(join(work,isCross?"witness":"book","julia/antt-project.json"),join(fresh,"antt-project.json"));
const check=(cwd:string,command:string,...args:string[])=>{
  const p=Bun.spawnSync(["nice","-n","19",antt,command,"--no-cache","-j","1",
      "--process-memory","4GiB",...args],{cwd,stderr:"inherit",stdout:"pipe"});
  if(p.exitCode!==0) throw Error(command+" failed in "+cwd);
  return p.stdout.toString();
};
console.log(check(fresh,"check","src"));
const crossed=[["braces","type"],["braces","wide"],["braces","exact"],["braces","nested_named"],
               ["witness","chain"],["witness","splat_read"],["witness","invalid_names"],
               ["witness","core_chain"],["witness","count_zip"]];
const positions=[["marks","mark_char"],["marks","mark_byte"],
                 ["prefixes","prefix_char"],["prefixes","prefix_string"],["prefixes","prefix_plain"]];
const previous=[["focus","local_arg"],["focus","stored_arg"],
                           ["params","param_alone"],["params","param_alone_wide"],
                           ["params","param_alone_exact"],["third","type_in_value_tuple_3"],
                           ["sizes","size_range"],["sizes","size_empty"],
                           ["iterators","zip_cycle"],["iterators","cycle_done"],
                           ["iterators","zip_enumerated"],
                           ["book","empty_broadcast_type"]];
for (const [name,slug] of isCross?crossed:process.argv.includes("--positions")?positions:[...previous,...positions]) {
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
