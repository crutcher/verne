// Regenerate the observations in scratch. The model never supplies the answers.
import {strict as assert} from "node:assert";
import {cpSync, writeFileSync} from "node:fs";
import {check, library, project, scratch} from "../check-experiment";

project("own",scratch,{});
cpSync(import.meta.dir + "/src",scratch + "/src",{recursive:true});
function observe(file:string) {
    const result = Bun.spawnSync([process.env.JULIA || "julia", "-O1", "--startup-file=no",
        "--threads=1", "-C", "x86-64", import.meta.dir + "/" + file],
        {cwd:scratch, stderr:"inherit", env:{...process.env, OPENBLAS_NUM_THREADS:"1"}});
    assert(result.success,file);
    return result.stdout.toString();
}
assert.equal(observe("witness.jl"),"2\n1\n2\n");
assert.equal(observe("silent.jl"),"");
const observations = observe("cases.jl");
assert.equal(observations.match(/^pub case\d+ : Check /gm)?.length,32);
writeFileSync(scratch + "/src/Observed.antt",observations);
console.log("Inner 2, local 1, outer 2. Checking 32 logs against both evaluators.");
library(scratch);
check(scratch);
