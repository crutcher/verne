// Use the definition's operations on lists, declarations and type names.
import {check, definition, project, scratch} from "../check-experiment";
import {cpSync} from "node:fs";
project("own",scratch,{julia:definition});
cpSync(import.meta.dir+"/src",scratch+"/src",{recursive:true});
check(scratch);

// Even identical input bytes and arguments can produce different diagnostics.
import {strict as assert} from "node:assert";
import {join,resolve} from "node:path";
import {flags,rc1,env} from "../study";
const file = "abstract_types.jl";
function observe(id:string) {
    const cwd = join(scratch,id);
    cpSync(resolve("tests/conformance/run",file),join(cwd,file));
    const p = Bun.spawnSync([rc1,...flags,file],{cwd,env});
    assert.equal(p.exitCode,1);
    const err = p.stderr.toString();
    assert(err.includes(join(cwd,file)) && err.includes("invalid subtyping"));
    return [p.stdout.toString(),err,err.replaceAll(cwd,"ROOT")];
}
const [x,a,n] = observe("left"), [y,b,m] = observe("right");
assert(x.length > 0 && x === y && a !== b && n === m);
console.log("Two roots, identical stdout, diagnostics differ only in the root");
