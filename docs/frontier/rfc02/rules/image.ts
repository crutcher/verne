// Read the existing AnTT host template as text. Discard the comparison
// against the image. Inspect the actual ending and streams instead.
import { existsSync, mkdirSync, cpSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { read, required, root, rows, run, save, work } from "./common";

const definition = join(root,"definition");
const rattle = required("RATTLE"), lib = join(rattle,"antt/lib"), logic = join(rattle,"rattle/logic/semantics");
const mounts = {std:lib,native:join(lib,"native"),text:join(lib,"native-text"),
  RattleIeee:join(logic,"ieee"),RattleIntegers:join(logic,"integers")};
const julia = join(work,"julia");
mkdirSync(julia,{recursive:true});
cpSync(join(definition,"src"),join(julia,"src"),{recursive:true});
const extensions = {"native-extensions":["nat","char","string"]};
save(join(julia,"antt-project.json"),{name:"julia",mounts,...extensions});
const host = read(join(definition,"tools/running.py")).match(/RUNNER = '''([\s\S]+?)-- ---- Is it what/)?.[1];
if (!host) throw Error("Check the AnTT host template");
for (const r of await rows()) {
  const dir = join(work,r.slug), src = join(dir,"src"), name = r.id+"Image";
  const file = join(src,name+".antt");
  if (!existsSync(join(dir,"export.json")) || !existsSync(file)) continue;
  if (process.argv[3] && process.argv[3]!==r.slug) continue;
  if (read(join(dir,"input.jl"))!==read(r.file)) throw Error("Changed input "+r.slug);
  const image = read(file);
  const parts = ["calls","throws","leavers"].filter(x=>image.includes("\n"+x+" = [\n"));
  if (parts.length!==1 || !image.includes("  -- 0 ")) continue;
  const lowerings = image.includes("\nabbrev pub lowerings :") ? "from many."+name+" use lowerings"
    : "abbrev lowerings : List (Val × ℕ × ℕ × Val)\nlowerings = []";
  const runner = host.replaceAll("%(name)s",r.id).replace("%%","%").replace("%(time)s","[ 116, 105, 109, 101 ]")
    .replace("%(now)d","4745336555193761792").replace("%(lowerings)s",lowerings)
    .replace("from julia.Meaning use view","from julia.Meaning use view, Sight, ended, came_back, stopped, fell, left, waits")
    .replace("uncaught, union","uncaught, gave_up, impossible, undefined, union");
  writeFileSync(join(src,"Run.antt"),runner+`
abbrev collect : ℕ × List Text × List Text × State → Sight × Text × Text
collect (n, o, e, s) = (view s, all_said o [], all_said e [])

abbrev pub answer : Option (Sight × Text × Text)
answer = elim (nth ${parts[0]} 0) [
    none ↦ none
  | some (f, _, _, _) ↦ some (collect (play 5000000 0 [] [] (booted image f []) (host_of f))) ]
`);
  writeFileSync(join(src,"Lib.antt"),"pub mod "+name+"\npub mod Run\n");
  save(join(dir,"antt-project.json"),{name:"many",mounts:{...mounts,julia},...extensions});
  const result = run(dir,"nf",[required("ANTT"),"nf","--whole","-j","1","--process-memory",process.env.NF_MEMORY??"4GiB",
    ...(process.env.NF_VALUES?["--memory-limit",process.env.NF_VALUES]:[]),
    "--step-limit","200000000000","src/Run.antt","answer"], Number(process.env.NF_SECONDS ?? 120));
  console.error(r.slug,result.code,(result.code===0?result.out:result.err).slice(0,200));
}
