// What the check.ts of the folders share whose proofs are about a small model of their own, or that only run Julia. (Those about the definition
// use check-experiment.ts.) Everything goes into a new folder under $WORK, or where the system puts temporary files, and is removed at the end,
// unless --keep is given. --warm uses AnTT's cache. Set RATTLE to a checkout of Rattle, ANTT to the proof checker, JULIA to the julia of
// 1.14.0-rc1 and JULIA_RC2 to that of 1.14.0-rc2.
import {strict as assert} from "node:assert";
import {cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {join, resolve} from "node:path";
import {tmpdir} from "node:os";

export const scratch = mkdtempSync(join(resolve(process.env.WORK || tmpdir()),"proof-"));
if (process.argv.includes("--keep")) console.log("Kept in",scratch);
else process.on("exit", () => rmSync(scratch,{recursive:true,force:true}));
export const env = {...process.env, OPENBLAS_NUM_THREADS:"1", JULIA_NUM_GC_THREADS:"1", TERM:"dumb"};
export const limits = ["-j","2","--process-memory","4GiB"];
export const antt = process.env.ANTT || "antt";
export const flags = ["-O1","--startup-file=no","--threads=1","-C","x86-64"];
export const rc1 = process.env.JULIA || "julia";
export const rc2 = process.env.JULIA_RC2 || "julia";
export const fresh = process.argv.includes("--warm") ? [] : ["--no-cache"];

export function execute(cmd:string[], cwd=scratch, input="", quiet=false) {
    const run = Bun.spawnSync(cmd, {cwd,env,stdin:Buffer.from(input),maxBuffer:16*1024*1024});
    const out = run.stdout.toString(), err = run.stderr.toString();
    assert(run.success,cmd.join(" ")+"\n"+out.slice(-1500)+"\n"+err.slice(-1500));
    if (quiet) assert.equal(err,"","Unexpected diagnostics: "+err.slice(-500));
    if (err) process.stderr.write(err);
    return out;
}

export function julia(dir:string, file="cases.jl", bin=rc1, args:string[] = []) {
    const out = execute([bin,...flags,join(dir,file),...args]);
    process.stdout.write(out);
}

export function project(folder:string, name="own", mounts:Record<string,string>={}) {
    const rattle = process.env.RATTLE;
    assert(rattle,"Set RATTLE to the checkout containing antt/lib");
    const std = resolve(rattle,"antt/lib");
    mkdirSync(join(folder,"src"),{recursive:true});
    writeFileSync(join(folder,"antt-project.json"),JSON.stringify({
        name, mounts:{std,native:join(std,"native"),text:join(std,"native-text"),...mounts},
        "native-extensions":["nat","char","string"]
    }));
}

export function model(dir:string) {
    project(scratch);
    cpSync(join(dir,"src"),join(scratch,"src"),{recursive:true});
    const lines = execute([antt,"check",...limits,...fresh,"src"]).trim().split("\n");
    console.log(lines.at(-1));
}
