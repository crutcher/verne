import {julia, model, rc2} from "../study";
model(import.meta.dir);
julia(import.meta.dir);
julia(import.meta.dir,"save.jl",rc2);

// Recount the saved observations. No package source is loaded.
import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const saved = readFileSync(import.meta.dir+"/upgrades.tsv","utf8").trim().split("\n").slice(1);
const sizes = {b:0,s:0,o:0};
const rivals = {absent:0,edited:0,unchanged:0};
let moved = 0, body = 0;
for (const line of saved) {
    const [step,place,change,old,num] = line.split("\t");
    assert(step in sizes && Number.isInteger(+num) && +num > 0);
    sizes[step as keyof typeof sizes] += +num;
    if (change === "dispatch") {
        assert(old in rivals);
        rivals[old as keyof typeof rivals] += +num;
    } else if (change === "body") body += +num;
    else {
        assert.equal(change,"same");
        if (place === "moved") moved += +num;
    }
}
assert.deepEqual(sizes,{b:256,s:256,o:256});
assert.deepEqual(rivals,{absent:27,edited:6,unchanged:1});
assert.deepEqual([body,moved],[25,115]);
console.log("Saved comparisons, former winner on a dispatch change",rivals);
