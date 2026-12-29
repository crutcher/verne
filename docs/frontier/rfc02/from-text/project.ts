// Use the same generated types and dependency contracts as the lowerer.
// Add sibling modules in scratch space. Only the import prefixes change.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";

export const here = import.meta.dir, root = resolve(here, "../../../..");
export const julia = process.env.JULIA ?? process.env.HOME+"/.local/opt/julia-1.14.0-rc1/bin/julia";
export const antt = process.env.ANTT ?? process.env.HOME+"/.local/share/rattle-toolchains/3237c149/antt";
export const flags = [julia, "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64"];
export const read = (file:string) => readFileSync(file,"utf8");
const dev = join(root, "bazel-bin/crates/verne/lower/lower.dev");
const lower = join(root, "crates/verne/lower");
const prefix = "Rattle.lower.specs.";
export const open = "unfolding "+prefix+"Open.FRONT";

export function prepare(prompts=false, rules=false, compact=false, views=false, extra:string[]=[]) {
  const dir = mkdtempSync(join(process.env.EVAL_WORK ?? tmpdir(), "from-text-"));
  const build = Bun.spawnSync(["nice","-n","19","bazel","build","--jobs=1","//crates/verne/lower:lower.dev"],
    {cwd:root, stdout:"pipe", stderr:"inherit"});
  if (build.stdout.length) process.stderr.write(build.stdout);
  if (build.exitCode!==0) throw Error("Could not build the lowerer's dependencies");
  const seed = Bun.spawnSync(["nice","-n","19", ...flags, join(here,"library.jl"), resolve(here,"../definition/tools/export.jl"),
    join(dir,"Library.antt"), ...(rules?["rules"]:[]), ...(prompts?["prompts"]:[]), ...(compact?["compact"]:[]), ...(views?["views"]:[]), ...extra], {cwd:dir, stdout:"pipe",stderr:"inherit"});
  writeFileSync(join(dir,"export.log"),seed.stdout);
  if (seed.exitCode!==0) throw Error("Could not export the library");
  return dir;
}

export function check(dir:string, extra:Record<string,string>={}, gcd=false, threads=2, arithmetic=true) {
  const files = realpathSync(dev+".runfiles"), output = join(dir,"lower.contracts");
  // As in the meaning experiment, read the paths that Bazel gave its .dev target.
  const args = ["nice","-n","19",join(files,"rattle+/rattle"),"contracts","--threads",String(threads),
    "--untracked","--crate-name","lower","--output",output];
  for (const [,flag,arg] of read(dev).matchAll(/'(--(?:logic|contracts|interface|logic-hashes|checked-logic))' '([^']+)'/g)) {
    const p = arg!.split("=");
    args.push(flag!, [...p.slice(0,-1),resolve(files,"_main",p.at(-1)!)].join("="));
  }
  if (!args.includes("--contracts")) throw Error("Unknown lower.dev format");
  const modules = new Set<string>();
  const add = (name:string,file:string) => args.push("--antt",name+"="+file);
  function put(name:string, source:string) {
    if (name!=="Lib") modules.add(name.split("/")[0]!);
    const path = join(dir, "src",name+".antt");
    mkdirSync(resolve(path,".."),{recursive:true});
    const text = source.replace(/^(from|use) (julia|own|unknown)\./gm, (_,w,k) =>
      w+" "+prefix+(k==="julia"?"Julia.":k==="unknown"?"Unknown.":""));
    writeFileSync(path,text);
    add(name+".antt",path);
  }
  for (const folder of ["specs","lemmas"]) for (const f of readdirSync(join(lower,folder),{recursive:true})) {
    if (f.endsWith(".antt") && !(folder==="specs" && f==="Lib.antt"))
      add((folder==="specs"?"":"Lemmas/")+f, join(lower,folder,f));
  }
  const definition = resolve(here,"../definition/src");
  for (const f of readdirSync(definition)) if (f.endsWith(".antt"))
    put(f==="Lib.antt"?"Julia":"Julia/"+f.slice(0,-5),read(join(definition,f)));
  put("Library",read(join(dir,"Library.antt")));
  put("Claim",read(resolve(here,"../evaluator/theorem/Claim.antt")));
  for (const name of ["Open","Captures","Handlers","Forms","Translate","Front","Stage",...(arithmetic?["Three"]:[])]) put(name,read(join(here,"src",name+".antt")));
  if (gcd) {
    // Gcds and what it imports, however unknown-inputs arranges its modules
    const deps:string[] = [];
    const visit = (x:string) => {
      if (deps.includes(x)) return;
      deps.push(x);
      for (const [,y] of read(resolve(here,"../unknown-inputs/src",x+".antt")).matchAll(/^(?:from|use) unknown\.(\w+)/gm)) visit(y!);
    };
    visit("Gcds");
    put("Unknown",deps.map(x=>"pub mod "+x+"\n").join(""));
    for (const x of deps) put("Unknown/"+x,read(resolve(here,"../unknown-inputs/src",x+".antt")));
    put("Gcd",read(join(here,"src/Gcd.antt")));
  }
  for (const [name,src] of Object.entries(extra)) put(name,src);
  put("Lib",[...modules].map(x=>"pub mod "+x+"\n").join("")+read(join(lower,"specs/Lib.antt")));
  args.push(join(lower,"src/lib.rt"));
  const before=performance.now();
  const p=Bun.spawnSync(args,{cwd:root,maxBuffer:32*1024*1024});
  const log=(p.stderr.toString()+p.stdout.toString()).replace(/\x1b\[[0-9;]*m/g,"");
  const seconds=(performance.now()-before)/1000;
  writeFileSync(join(dir,"check.log"), log);
  return {ok:p.exitCode===0 && existsSync(output), seconds, log, output};
}
