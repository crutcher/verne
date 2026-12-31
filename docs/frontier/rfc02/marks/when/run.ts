// Export each signature into its own scratch project, then try the path generator.
import { cpSync, existsSync, rmSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const dir = import.meta.dir, u = resolve(dir, "../../unknown-inputs");
const definition = resolve(u, "../definition");
const work = process.env.EVAL_WORK!;
const read = (file: string) => readFileSync(file, "utf8");
const root = process.env.IMAGES ?? mkdtempSync(resolve(work, "marks-"));
console.log(root);
const julia = [process.env.JULIA ?? process.env.HOME + "/.local/opt/julia-1.14.0-rc2/bin/julia",
  "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64"];
const rattle = process.env.RATTLE ?? resolve(Bun.spawnSync(["git","-C",u,"rev-parse","--path-format=absolute","--git-common-dir"]).stdout.toString().trim(),"../../rattle");
const env = { ...process.env, RATTLE:rattle, TMPDIR:root, EVAL_WORK:root, EXPORT_PATHS:"1", TRACE:"1" };
function setup(cmd: string[]) {
  const p = Bun.spawnSync(cmd, {cwd:root,env});
  if (!p.success) throw Error(p.stderr.toString());
  return p.stdout.toString().trim();
}
if (!process.env.IMAGES) symlinkSync(definition,root+"/definition");
cpSync(u+"/antt.sh",root+"/project/antt.sh");
setup(["bash","project/antt.sh","--version"]);
const probes = read(dir+"/probes.tsv").trim().split("\n");
const targets = (process.env.IMAGES ? read(root+"/selected.tsv").trim() : setup([...julia, dir+"/select.jl"])).split("\n");
writeFileSync(root+"/selected.tsv",targets.join("\n")+"\n");
const indices = process.argv.slice(2).map(Number);
const command = (stage:string) => async (label:string, cmd:string[], seconds=Number(process.env.LIMIT ?? 120)) => {
  const p = Bun.spawn(["timeout","-k","2",String(seconds),...cmd],{cwd:stage,env:{...env,EVAL_WORK:stage},stdout:"pipe",stderr:"pipe"});
  const [status,out,err] = await Promise.all([p.exited,p.stdout.text(),p.stderr.text()]);
  writeFileSync(stage+"/"+label+".log", out+"\n"+err);
  if (status !== 0) return label+" "+status+" "+(err.match(/^error: (?:stops: )?(.+)/m)?.[1] ?? err.split("\n")[0]).slice(0,160);
  if (label === "export" && !out.includes("0 programs left out")) return out.trim().split("\n").at(-1)!;
  return "";
};
const todo = indices.length ? indices : probes.map((_,i)=>i+1);
// One image for the rows of a run. A call that no probe makes has no list
// of rivals in the image, so there is a probe for each way through a method.
// A probe that starts with = is a whole call, for a way that no argument takes.
const shared = root+"/shared";
if (!existsSync(shared+"/src/ProbeImage.antt")) {
  mkdirSync(shared+"/src",{recursive:true});
  const calls = todo.flatMap(i => { const [f,xs,,more] = probes[i-1]!.split("\t"); return [xs!, ...(more ? more.split(" ; ") : [])].map(x => x.startsWith("=") ? x.slice(1) : f+"("+x+")"); });
  writeFileSync(shared+"/probe.jl", calls.map((c,k) => "t"+String(k+1).padStart(3,"0")+"() = (Base."+c+"; 0)\n").join(""));
  const why = await command(shared)("export",[...julia,definition+"/tools/export.jl","--batch","probe.jl","src"],Number(process.env.EXPORT_LIMIT ?? 1500));
  if (why) throw Error(why);
}
async function test(i:number) {
  const [n, name, file, line, types] = targets[i-1]!.split("\t");
  const shape = probes[i-1]!.split("\t")[2];
  const stage = root+"/"+n;
  mkdirSync(stage+"/src",{recursive:true});
  const run = command(stage);
  let why = "";
  if (!why) {
    for (const s of readdirSync(u)) if (s.endsWith(".ts") || s==="src" || s==="base") cpSync(u+"/"+s,stage+"/"+s,{recursive:true});
    cpSync(root+"/project/antt-project.json",stage+"/antt-project.json");
    cpSync(shared+"/src/ProbeImage.antt",stage+"/src/ProbeImage.antt");
    for (const m of ["Candidate", "Whole"]) rmSync(stage+"/src/"+m+".antt",{force:true});
    const lib = stage+"/src/Lib.antt";
    writeFileSync(lib,read(lib)+"pub mod ProbeImage\n");
    why = await run("flatten",["bun","flatten.ts","--image","ProbeImage","--dispatch","--shapes","--batch-tests","--float-terms","--source",file,"--line",line,"--types",process.env.TYPES ?? (shape || types!),"--",name,"Candidate"]);
    const paths = !why ? read(stage+"/src/Candidate.antt").match(/^-- Left open: .*$/gm) ?? [] : [];
    // flatten.ts has checked the theorem. It covers the arguments whose path isn't left open.
    if (paths.length) why = "in part, "+paths.length+" left open: "+[...new Set(paths.map(p => p.slice(14).split(" WHEN ")[0]!.slice(0,90)))].join("; ");
    if (!why) why = await run("whole",["bun",u+"/next-method/whole.ts"]);
    if (!why) why = await run("check",[process.env.ANTT ?? process.env.HOME+"/.local/share/rattle-toolchains/3237c149/antt","check","-j","1","--process-memory","4GiB","src/Whole.antt"]);
  }
  console.log(n,name,why||"whole");
  writeFileSync(stage+"/result",why||"whole");
}
async function worker(){while(todo.length) await test(todo.shift()!);}
await Promise.all(Array.from({length:Number(process.env.WORKERS ?? 1)},worker));
