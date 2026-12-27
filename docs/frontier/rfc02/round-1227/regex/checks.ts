// Mount the standalone RFC 02 projects against one staged definition.
// The original source directories never receive project files or images.
import {cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from "node:fs";
import {resolve, basename} from "node:path";
import {antt, project} from "../../evaluator/find";

if (!process.env.EVAL_WORK) throw Error("Set EVAL_WORK");
const base = resolve(import.meta.dir,"../../");
const work = resolve(process.env.EVAL_WORK), dst = work+"/checks";
const julia = work+"/definition";
const read = (file:string) => readFileSync(file,"utf8");
const config = JSON.parse(project("test"));
const mounts:Record<string,string> = {julia, RattleSep: resolve(config.mounts.RattleIeee,"../../sep")};
const files = (path:string) => readdirSync(base+"/"+path).filter(n=>n.endsWith(".antt")).map(n=>path+"/"+n);
function mount(name:string,from:string|string[],extras:string[] = []) {
  const dir = dst+"/"+name;
  mkdirSync(dir+"/src",{recursive:true});
  if (typeof from==="string") cpSync(base+"/"+from,dir+"/src",{recursive:true});
  else {
    for (const f of from) cpSync(base+"/"+f,dir+"/src/"+basename(f));
    const ns = [...extras,...from.map(f=>basename(f,".antt"))];
    writeFileSync(dir+"/src/Lib.antt",ns.map(n=>"pub mod "+n+"\n").join(""));
  }
  writeFileSync(dir+"/antt-project.json",project(name,mounts));
  mounts[name]=dir;
}
// These roots request every public module of a group in one fresh run.
function group(name:string,libs:string[],first=0,end=Infinity) {
  const uses:string[] = [];
  for (const lib of libs) {
    const src = read(mounts[lib]+"/src/Lib.antt");
    for (const m of src.matchAll(/^pub mod (\w+)/gm))
      uses.push("use "+lib+"."+m[1]+" as M"+uses.length);
  }
  mount(name,[],["All"]);
  writeFileSync(mounts[name]+"/src/All.antt",uses.slice(first,end).join("\n")+"\n");
}
const [cmd,...more] = process.argv.slice(2);
if (cmd==="setup") {
  for (const name of ["choosing","index","names","numbers","tasks"]) mount(name,name+"/src");
  mount("basis","stackless/basis/src");
  mount("jump",["jump/specs/Interface.antt"]);
  mount("hot","redefine/bench/specs");
  mount("redefine","redefine/src");
  mount("cold",files("boot-load"));
  mount("more",["evaluator/theorem/Claim.antt","readings/Metered.antt"]);
  mount("safe","same-state/src");
  cpSync(base+"/same-state/gen",mounted("safe")+"/gen",{recursive:true});
  cpSync(base+"/same-state/proofs",mounted("safe")+"/proofs",{recursive:true});
  adapters();
  group("small",["choosing","index","names","numbers","tasks","basis","jump","hot","redefine","cold","more","safe"]);
  mount("unknown","unknown-inputs/src");
  mount("gpu","plain-gpu/src");
  mount("trial",["second-method/Observe.antt"]);
  group("arrays",["unknown","gpu","trial"]);
  for (let i=0;i<5;i++) group("part"+i,["unknown","gpu","trial"],i*44,i===4?Infinity:(i+1)*44);
  mount("needs",files("needs/proofs"),["SevenImage","ListenImage"]);
  delete mounts.needs;
  mount("archive",["needs/reader/Keys.antt","needs/reader/Receipt.antt"],["Frozen","Failure"]);
  mounts.needs=mounted("needs");
  mount("comparison",["needs/reader/Equal.antt"]);
  group("saved",["needs","archive","comparison"]);
  for (const [name,group] of [["seven","deep budget trace tasks garbage file"],["listen","line readline"]]) {
    writeFileSync(dst+"/"+name+".jl",group.split(" ").map(p=>read(base+"/needs/programs/"+p+".jl")).join(""));
  }
  process.exit(0);
}
function mounted(name:string) {return name==="definition" ? julia : dst+"/"+name}
// Extend the quotation generator with the new type parameter and the
// primitive used to read a digit in the Unicode table. No proof is assumed.
function adapters() {
  const gen=mounted("safe")+"/gen/";
  function replace(file:string,from:string,to:string) {
    const path=gen+file, text=read(path);
    if (!text.includes(from)) throw Error(file+" has changed");
    writeFileSync(path,text.replace(from,to));
  }
  replace("core.ts",'j("Verbs.Got")])','j("Verbs.Got"),j("RxTokens.Result")])');
  replace("quote.ts","  if(nativeOp(k))",`  if(k==='"Prim.Native.Char.code"')return call(g,node(tag("codeChar",arrow(char,nat),"code"),arrow(char,nat)),xs)
  if(nativeOp(k))`);
  replace("laws.ts",'from Prim.Native.Char use char"','from Prim.Native.Char use char, code"');
}
// Generated statements mention every intermediate abbreviation by its
// global name. Expose the matcher internals just in the proof's mount.
function linkProof(dir:string) {
  const visible=mounted("visible");
  mkdirSync(visible,{recursive:true});
  cpSync(julia+"/antt-project.json",visible+"/antt-project.json");
  cpSync(julia+"/src",visible+"/src",{recursive:true});
  for (const file of readdirSync(visible+"/src")) {
    if (!/^(PCRE|Rx\w+)\.antt$/.test(file)) continue;
    const path=visible+"/src/"+file;
    writeFileSync(path,read(path).replace(/^abbrev (?!pub |mutual)/gm,"abbrev pub ")
      .replace(/^record (Scope|State) : Type 0 where(\n  \w+ : [^\n]+)+/gm,block=>block.replace(/^  (\w+) :/gm,"  pub $1 :"))
      .replace(/^(data|record) /gm,"pub $1 "));
  }
  const path=dir+"/antt-project.json";
  writeFileSync(path,project("safe",{julia:visible}));
  // Both Verbs and RxTokens define >>=. The generator selected Verbs
  // in a module whose only use of that notation is Result's own bind.
  const file=dir+"/src/Does33.antt", text=read(file);
  if (!text.includes("fRxTokens_bind A B = λ f g. f >>= g") ||
      text.split("\n").filter(l=>!l.startsWith("--") && l.includes(" >>= ")).length!==1)
    throw Error("check the generated imports for Result's bind");
  writeFileSync(file,text.replace("from julia.Verbs use ◌>>=◌","from julia.RxTokens use ◌>>=◌"));
}
if (cmd==="link") {
  linkProof(mounted(more[0]??"generated"));
  process.exit(0);
}
// Follow needs/archive.ts. Save whole normal forms, including the state of
// a failing program. The two reader proofs will check these against Send.
if (cmd==="freeze") {
  const nf=(value:string) => {
    const p=Bun.spawnSync(["timeout","110",antt(),"nf","--whole","-j","1","--process-memory","2500MiB","src/Send.antt",value],
      {cwd:mounted("needs"),stderr:"inherit",maxBuffer:32*1024*1024});
    if (!p.success) throw Error("could not print "+value);
    return p.stdout.toString().trim();
  };
  for (const value of ["cutoff","crash"]) {
    const term=nf(value);
    if (!term.startsWith("record {")) throw Error("expected a state");
    const body=term.replaceAll("julia.State.","S.").replaceAll("julia.Names.","N.").replaceAll("std.Bool.","B.")
      .replaceAll("std.Option.","").replaceAll("std.List.","");
    const file=value==="cutoff"?"Frozen":"Failure";
    writeFileSync(mounted("archive")+"/src/"+file+".antt",[
      "from std.List use [], ◌∷◌", "from std.Option use some, none",
      "use std.Bool as B", "use julia.Names as N", "use julia.State as S",
      ...(file==="Failure"?["from Prim.Native.Nat use ℕ","abbrev pub moves : ℕ","moves = "+nf("moves")]:[]),
      "abbrev pub saved : S.State", "saved =", "  "+body, ""
    ].join("\n"));
  }
  process.exit(0);
}
function fastRoots() {
  mounts.fast=mounted("fast");
  group("arith",["fast"],0,19);
  group("strings",["fast"],19);
}
if (cmd==="fast-roots") { fastRoots(); process.exit(0); }
if (cmd==="fast-mount") {
  const dir=mounted("fast"), file=dir+"/antt-project.json";
  const p=Bun.spawnSync(["bun",base+"/fast-paths/mount.ts",dir],{stderr:"inherit"});
  if (!p.success) process.exit(1);
  const info=JSON.parse(read(file));
  info.mounts.julia=julia;
  writeFileSync(file,JSON.stringify(info));
  fastRoots();
  process.exit(0);
}
if (!cmd || !/^\w+$/.test(cmd)) throw Error("checks.ts setup | PROJECT [source]");
if (cmd==="generated" && !read(mounted(cmd)+"/src/Lib.antt").includes("pub mod Whole")) throw Error("incomplete proof generation");
const cwd=mounted(cmd), flags=["--no-cache","-j",process.env.JOBS??"1","--process-memory",process.env.MEMORY??"2500MiB"];
// Same two stages as same-state/check.ts. Give each its own time limit.
if (cmd==="generate") {
  const dest=mounted("generated");
  mkdirSync(dest,{recursive:true});
  const roots=Bun.spawnSync(["timeout","114",antt(),"print","--standalone",...flags,"src/Roots.antt"],
    {cwd:mounted("safe"),stderr:"inherit",maxBuffer:32*1024*1024});
  if (!roots.success || !roots.stdout.length) throw Error("could not print the step");
  writeFileSync(dest+"/roots",roots.stdout);
  const original=read(mounted("safe")+"/src/Support.antt");
  try {
    const support=Bun.spawnSync(["timeout","30","bun","gen/roots.ts"],{cwd:mounted("safe"),
      env:{...process.env,EVAL_WORK:dest},stderr:"inherit"});
    if (!support.success) throw Error("failed to generate support predicates");
    const gen=Bun.spawnSync(["timeout","135","bun","gen/generate.ts"],{cwd:mounted("safe"),
      env:{...process.env,EVAL_WORK:dest},stdout:"inherit",stderr:"inherit"});
    if (!gen.success) throw Error("could not generate the whole proof");
    linkProof(dest);
  } finally {
    writeFileSync(mounted("safe")+"/src/Support.antt",original);
  }
  process.exit(0);
}
const p=Bun.spawnSync(["timeout","114",antt(),"check",...flags,...(more.length ? more : ["src"])],
  {cwd,stdout:"inherit",stderr:"inherit"});
process.exit(p.exitCode??1);
