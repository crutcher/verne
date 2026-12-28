import {join,resolve} from "node:path";
import {strict as assert} from "node:assert";
import {julia,rc1,execute,flags} from "../check-alone";
const here = import.meta.dir;
julia(here,"cases.jl",rc1,[resolve("docs/frontier/rfc02/definition/tools/programs/many_task_state.jl")]);
julia(here,"scope.jl");
for (const mode of ["yes","min"]) {
    const out = execute([rc1,...flags,"--compile="+mode,join(here,"generated.jl")]);
    console.log(mode,out.trim());
    assert.equal(out,"(Int64, Float64)\n"+(mode === "yes" ? "1.5" : "InexactError")+"\n");
}

// Check the general extension law and both endings on the actual definition.
import {copyFileSync} from "node:fs";
import {project, definition, scratch, check} from "../check-experiment";
project("own",scratch,{julia:definition});
for (const name of ["Entry","Equivalent","Cuts","Lib"]) {
    const src = ["Entry","Equivalent"].includes(name) ? "../interrupts/src" : "src";
    copyFileSync(join(here,src,name+".antt"), join(scratch,"src",name+".antt"));
}
check(scratch);
