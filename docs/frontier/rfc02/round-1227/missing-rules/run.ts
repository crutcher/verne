// Run a group or selected IDs. Use AnTT's usual cache and the existing evaluator binary.
// Images are inputs. Only after recording the definition's response do we run the reference.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { homedir } from "node:os";
import { parse, said, judge, wanted, written } from "../../evaluator/answer";
import { print, rootOf, type Program } from "../../evaluator/core";
import { pack } from "../../evaluator/pack";
import { evaluate } from "../../evaluator/evaluate";
import { antt, project } from "../../evaluator/find";
import { checksum } from "../../evaluator/definition";

const read = (f: string) => readFileSync(f, "utf8");
const env = process.env, W = resolve(env.EVAL_WORK!), own = import.meta.dir;
const def = W + "/definition", old = env.IMAGES ?? "/opt/verne-yardstick/images";
const saved = old + "/all442/count/work/project/src";
const bin = env.EVAL_BIN ?? homedir() + "/src/crutcher/jattle/.claude/worktrees/plan-images/bazel-bin/docs/frontier/rfc02/evaluator/evaluator_unproved";
const julia = [env.JULIA ?? homedir() + "/.local/opt/julia-1.14.0-rc2/bin/julia", "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64"];
const yard = resolve(own, "../../yardstick");
const names = ["Public", "Stream", "Lower", "Methods", "Llvm"];
const reasons = ["jl_module_public_p", "ios_file", "lowerer", "without exactly one possible method", "llvmcall"];
const [group, ...which] = process.argv.slice(2);
if (!names.includes(group!)) throw Error("Expected group " + names.join(" | "));
const index = names.indexOf(group!);
const inputs = read(own + "/given/images.tsv").trimEnd().split("\n").slice(1)
  .map(s => s.split("\t")).filter(row => (row[8] || row[5] || "").includes(reasons[index]!));
if (inputs.length !== [12,10,24,5,5][index]) throw Error("Check the baseline");
const out = W + "/results", src = W + "/" + group, hash = checksum(def + "/src");
mkdirSync(out, {recursive:true});
const use = (id: string) => !which.length || which.includes(id);
const dir = mkdtempSync(W + "/judge-");
mkdirSync(dir + "/src");
writeFileSync(dir + "/antt-project.json", project("many", {julia:def}));
type Row = { group: string, id: string, name: string, image: string, revision: string, result: string, moves: number, reason: string, status: number, stdout: number, stderr: number };
const rows: Row[] = [];
function record(id: string, name: string, image: string, result: string, moves: number, reason: string, ref: ReturnType<typeof reference>) {
  const row = {group:group!,id,name,image,revision:hash,result,moves,reason,status:ref.exitCode,stdout:ref.stdout.length,stderr:ref.stderr.length};
  console.log([id,result,moves,reason].join(" "));
  rows.push(row);
  writeFileSync(out+"/"+id+".json",JSON.stringify(row));
}
function reference(id: string, p?: Program) {
  const cwd = mkdtempSync(dir + "/ref-");
  const args = p && p.term !== "answer" ? ["-e", 'include(ARGS[1]); getfield(Main, Symbol(ARGS[2]))()', own+"/cases/"+group+".jl", p.term]
    : [yard + "/show_inputs.jl", old + "/all442/in/" + id + ".in"];
  const r = Bun.spawnSync([...julia, ...args], {cwd, timeout:60000, env:{...env,OPENBLAS_NUM_THREADS:"1"}});
  if (r.exitedDueToTimeout || r.signalCode) throw Error("rc2 failed " + id);
  writeFileSync(dir+"/"+id+".out", r.stdout);
  writeFileSync(dir+"/"+id+".err", r.stderr);
  return r;
}
const pre = read(saved+"/RunD0162.antt").split("abbrev pub answer :")[0]!.replace("play 1000000 0", "play "+(env.MOVES ?? "20000000")+" 0");
function run(image: string, name: string, path: string) {
  const body = read(path);
  const probes = image === group;
  const ids = probes ? Array.from({length:20},(_,i)=>"t"+String(i+1).padStart(3,"0")) : ["answer"];
  const cases: Program[] = [];
  let run = pre.replace("many.D0162Image", "many."+image+"Image");
  let extra = "";
  if (group === "Lower" && body.includes("abbrev pub lowerings :")) {
    run = "use julia.State as S\nuse text.TextBytes as B\nfrom many."+image+"Image use lowerings\n" +
      run.replace(/abbrev play :[^]*?(?=abbrev all_said :)/,read(own+"/lowering.antt.in"))
        .replace("(booted image f []))","(booted image f []) (select (program f calls 1) lowerings))");
  }
  if (group === "Stream") {
    extra = "pub mod Files\n";
    writeFileSync(dir+"/src/Files.antt", read(own+"/Files.antt"));
    run = "use many.Files as F\nuse julia.State as S\n" +
      run.replace(/abbrev play :[^]*?(?=abbrev all_said :)/,read(own+"/streams.antt.in"));
  }
  for (const term of ids) {
    const hit = body.match(new RegExp("^  \\(struct typeof⟨"+(probes ? term : "t001")+"⟩ .*?-- (\\d+) ", "m"));
    if (!hit || hit.index! < body.indexOf("\ncalls = [") || hit.index! > body.indexOf("\nthrows =")) throw Error("Expected a normal call for " + image + " " + term);
    run += "\nabbrev pub "+term+" : Report\n"+term+" = report right (nth calls "+hit[1]+")\n";
    cases.push({image,term,id:probes ? image+term.slice(1) : image});
  }
  writeFileSync(dir+"/src/Lib.antt", extra+"pub mod "+image+"Image\npub mod Run"+image+"\npub mod Batch\n");
  writeFileSync(dir+"/src/"+image+"Image.antt",body);
  writeFileSync(dir+"/src/Run"+image+".antt",run);
  const folder = dir + "/" + image;
  mkdirSync(folder);
  print(antt(),dir,folder,cases);
  const file = folder + "/" + image;
  const version = body.match(/Julia (1\.14\.0-rc\d)/)?.[1] ?? "unknown";
  for (const p of cases) {
    const packfile = file+".pack";
    pack(file+".core",rootOf(p),packfile,folder+"/shared.core");
    let wire: string;
    try {
      wire = evaluate(bin,[packfile,"--disable=0"],255,["prlimit","--as=4294967296","--"]).wire;
    } catch (error) {
      if (!(error instanceof Error) || error.message !== "no answer in 255 s") throw error;
      record(p.id,probes ? p.term : name,version,"timeout",0,error.message,reference(p.id,p));
      continue;
    }
    const s = said(parse(wire,JSON.parse(read(packfile+".json")).ctors));
    writeFileSync(dir+"/"+p.id+".answer",written(s));
    const r = judge(s,wanted(run,body,p.term));
    const ref = reference(p.id,p);
    const same = ref.exitCode === 0 && s.out.equals(ref.stdout) && s.err.equals(ref.stderr);
    const prefix = ref.stdout.subarray(0,s.out.length).equals(s.out) && ref.stderr.subarray(0,s.err.length).equals(s.err);
    let result: string = r.verdict, reason = r.reason;
    if (result === "right" && !same) { result = "differs"; reason = "rc2 exit or streams"; }
    if (result === "too long") reason += ", "+s.out.length+" stdout and "+s.err.length+" stderr bytes";
    if ((result === "stops" || result === "too long") && !prefix) reason += " (rc2 prefix differs)";
    record(p.id,probes ? p.term : name,version,result,r.moves,reason,ref);
  }
}
console.log(group,hash,dir);
for (const [,id,name] of inputs) {
  if (!use(id!)) continue;
  const sources = group === "Lower" ? [W+"/fresh"] : [saved,old+"/big/project/src"];
  const path = sources.map(d=>d+"/"+id+"Image.antt").find(existsSync);
  if (!path && group === "Lower") {
    const failure = read(W+"/prep/"+id+"/export.log").match(/^  t001: (.+)$/m);
    if (!failure) throw Error("Missing export result for "+id);
    const reason = failure[1]!.startsWith("not judged:") ? "exporter and rc2 differ" : failure[1]!;
    record(id!,name!,"none","no image",0,reason,reference(id!));
    continue;
  }
  if (!path) throw Error("Missing "+id);
  run(id!, name!, path);
}
if (use("own")) run(group!,group!,src+"/"+group+"Image.antt");
