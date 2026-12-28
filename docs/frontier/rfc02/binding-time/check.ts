// Use fresh processes so the generated graphs do not share worlds.
import {strict as assert} from "node:assert";
import {join} from "node:path";
import {execute,flags,julia,rc2} from "../check-alone";
julia(import.meta.dir,"cases.jl",rc2);
console.log(execute([rc2,...flags,"--depwarn=error",join(import.meta.dir,"paths.jl")]).trim());
const totals = [0,0,0,0,0,0];
for (let seed=1; seed<=5; seed++) {
    const line = execute([rc2,...flags,join(import.meta.dir,"graphs.jl"),String(seed),"30"]);
    const counts = line.trim().split(" ").map(Number);
    assert.equal(counts.length,totals.length);
    counts.forEach((n,i) => totals[i] += n);
}
assert.deepEqual(totals,[53,40,40,150,150,75]);
console.log("150 graphs, mismatches for old lookup, cycle before and after, deletion, isolation and type",totals);
