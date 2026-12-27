// One yardstick workspace per input. Save observations independently of the image.
import assert from "node:assert/strict";
import { copyFileSync, cpSync, existsSync, mkdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { work } from "./corpus";
import { file, sha } from "./draw";

const rfc = resolve("docs/frontier/rfc02");
const binary = process.env.RC2 ?? process.env.HOME + "/.local/opt/julia-1.14.0-rc2/bin/julia";
const flags = ["-O1","--startup-file=no","--threads=1","-C","x86-64"];
const def = work + "/definition";
const env = {...process.env, RC2:binary, JULIA:resolve("docs/frontier/rfc02/round-1227/count-on-rc2/julia.sh"), DEFINITION:def,
  OPENBLAS_NUM_THREADS:"1", PYTHONDONTWRITEBYTECODE:"1", JULIA_DEPOT_PATH:work+"/depot:",
  PATIENCE:"20000000", MOVES:"20000000", JUDGE_ANYWAY:"1", NPROC:"1"};
const inputs: {id:string; sha256:string; pending:boolean; fresh:boolean}[] = JSON.parse(file(work+"/inputs.json"));
const dir = (p:string) => mkdirSync(p,{recursive:true});
dir(work+"/depot");
const version = Bun.spawnSync([binary,...flags,"--version"],{env});
assert.equal(version.stdout.toString().trim(),"julia version 1.14.0-rc2");
if (!existsSync(def)) {
  for (const path of ["tools","src","prelude","table.tsv"])
    cpSync(rfc+"/definition/"+path,def+"/"+path,{recursive:true});
  for (const name of ["arity","export","readback","unicode"]) {
    const path = def+"/tools/"+name+".jl";
    const guard = 'VERSION == v"1.14.0-rc1" || error("this is for Julia 1.14.0-rc1")';
    const source = file(path);
    assert.equal(source.split(guard).length,2);
    writeFileSync(path,source.replace(guard,'VERSION in (v"1.14.0-rc1", v"1.14.0-rc2") || error("expected Julia 1.14.0-rc1 or rc2")')
      .replaceAll("in Julia 1.14.0-rc1, as data","in Julia $(VERSION), as data"));
  }
}
// Optional hand-in bound. GNU timeout covers the subprocess group, including
// Julia processes the exporter launches. An interrupted stage stays pending.
const handIn = process.argv[4] ? Date.parse(process.argv[4]) : Infinity;
function bounded(cmd:string[]) {
  if (handIn === Infinity) return cmd;
  const seconds = Math.floor((handIn-Date.now())/1000);
  if (seconds<1) throw Error("hand-in cutoff");
  return ["timeout","-k","5",String(seconds),...cmd];
}
async function execute(cmd:string[],cwd:string,tmp:string,timeout:number) {
  const p = Bun.spawn(cmd,{env:{...env,TMPDIR:tmp},cwd,stdin:"ignore",stdout:"pipe",stderr:"pipe",timeout:timeout*1000,killSignal:"SIGKILL"});
  const [out,err,status] = await Promise.all([p.stdout.bytes(),p.stderr.bytes(),p.exited]);
  return {out:Buffer.from(out).toString("base64"),err:Buffer.from(err).toString("base64"),status,signal:p.signalCode};
}
async function one({id,sha256}:typeof inputs[number]) {
  const root = work+"/jobs/"+id;
  if (existsSync(root+"/complete.json")) return;
  assert(!existsSync(root),"Incomplete workspace "+id);
  const start = Date.now(), input = root+"/in/"+id+".in";
  for (const sub of ["in","export","tmp","project/julia"]) dir(root+"/"+sub);
  symlinkSync(def+"/src",root+"/project/julia/src");
  copyFileSync(work+"/in/"+id+".in",input);
  assert.equal(sha(await Bun.file(input).bytes() as Buffer),sha256);
  const refs = [];
  for (let i=0;i<2;i++) {
    const cwd = root+"/reference";
    dir(cwd);
    refs.push(await execute([binary,...flags,...(id.startsWith("D")?[rfc+"/yardstick/show_inputs.jl"]:[]),input],cwd,root+"/tmp",90));
    rmSync(cwd,{recursive:true});
  }
  writeFileSync(root+"/reference.json", JSON.stringify(refs));
  // Some uncaught errors print only a message. Recover the type independently.
  // Neither of the direct observations is taken from this helper.
  if (!id.startsWith("D") && refs.some(r => r.status===1)) {
    const probe = "try Base.include(Main, only(ARGS)) catch ex; let x=ex; while x isa LoadError; x=x.error; end; write(\"caught\",string(nameof(typeof(x)))); end; end";
    dir(root+"/witness");
    const result = await execute([binary,...flags,"-e",probe,input],root+"/witness",root+"/tmp",90);
    writeFileSync(root+"/probe.json",JSON.stringify(result));
  }
  const exportRun = await execute(bounded(["python3",rfc+"/yardstick/yardstick.py","export",root]),root,root+"/tmp",1200);
  assert(!exportRun.status, id+" "+Buffer.from(exportRun.err,"base64").toString().slice(-800));
  const log = file(root+"/logs/"+id+".export").split("\n")[0];
  finish(id,sha256,log,Math.round((Date.now()-start)/1000));
}
function finish(id:string,sha256:string,log:string,seconds?:number) {
  const root = work+"/jobs/"+id;
  const info = {id,sha256,log,seconds};
  writeFileSync(root+"/done.tmp",JSON.stringify(info));
  renameSync(root+"/done.tmp",root+"/complete.json");
  console.log(new Date().toISOString(),id,info.seconds,log.slice(0,100));
}
// Recover when dispatch stopped after yardstick finished but before the parent
// collected its exit. Only accept finished logs paired with both references.
function collect(p:typeof inputs[number]) {
  const home = work+"/jobs/"+p.id;
  if (!existsSync(home) || existsSync(home+"/complete.json")) return;
  const log = file(home+"/logs/"+p.id+".export").split("\n")[0];
  assert(/^(OK|CANT) /.test(log));
  assert.equal(JSON.parse(file(home+"/reference.json")).length,2);
  assert.equal(sha(file(home+"/in/"+p.id+".in")),p.sha256);
  finish(p.id,p.sha256,log);
}
const cores = Number(process.argv[2]);
assert(Number.isInteger(cores) && cores>0 && cores<=14);
if (!existsSync(work+"/checked.txt")) {
  const check = Bun.spawnSync([process.execPath,"docs/frontier/rfc02/round-1227/count-on-rc2/check.ts"],{stdout:"inherit",stderr:"inherit"});
  assert(check.success,"Runner imports failed to check");
}
const deadline = process.argv[3] ? Date.parse(process.argv[3]) : Infinity;
assert(deadline> Date.now() && handIn>=deadline);
const priority = (x:typeof inputs[number]) => x.pending ? 0 : x.fresh ? 1 : 2;
const queue = inputs.sort((a,b) => priority(a)-priority(b) || a.sha256.localeCompare(b.sha256));
async function processInput(p:typeof inputs[number]) {
  const home = work+"/jobs/"+p.id;
  // When extending dispatch after the first queue closed, reserve a slot
  // for each input already owned by that dispatcher until it finishes.
  if (process.env.DRAIN==="1" && existsSync(home)) {
    while (Date.now()<deadline && !existsSync(home+"/answer.json")) {
      if (existsSync(home+"/complete.json") && !JSON.parse(file(home+"/complete.json")).log.startsWith("OK ")) break;
      // measure.ts creates evaluate before printing Batch. If the previous
      // dispatcher then hit its hard cutoff, it removed evaluate and left
      // Batch and the image. Keep that row pending without reserving a slot.
      if (existsSync(home+"/project/src/Batch.antt") && !existsSync(home+"/evaluate")) break;
      await Bun.sleep(2000);
    }
    return;
  }
  if (process.env.WAIT_FOR?.split(",").includes(p.id)) {
    const done = existsSync(home+"/complete.json") ? home+"/answer.json" : home+"/logs/"+p.id+".export";
    while (!existsSync(done) && Date.now()<deadline) await Bun.sleep(2000);
    await Bun.sleep(1000);
  }
  collect(p);
  await one(p);
  if (existsSync(home+"/answer.json") || !JSON.parse(file(home+"/complete.json")).log.startsWith("OK ")) return;
  assert(!existsSync(home+"/evaluate"),p.id+" is in progress");
  const child = Bun.spawn(bounded([process.execPath,"--smol","docs/frontier/rfc02/round-1227/count-on-rc2/measure.ts",p.id]),{stdout:"inherit",stderr:"inherit"});
  const status = await child.exited;
  if (status===124 && Number.isFinite(handIn)) {
    rmSync(home+"/evaluate",{force:true,recursive:true});
    console.log(p.id,"pending at hand-in");
  } else assert.equal(status,0,p.id);
}
await Promise.all(Array.from({length:cores},async () => {
  while (queue.length && Date.now()<deadline) {
    const p = queue.shift()!;
    try { await processInput(p); }
    catch(e) { console.error(p.id,String(e)); process.exitCode=1; }
  }
}));
