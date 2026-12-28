// Use the public decision function and the same answer shapes as its tests.
import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {julia,rc1,rc2} from "../check-alone";

const {counted,verdicts} = await import(resolve("tools/typescript/src/difftest.ts"));
const before = counted.refused;
const decisions = verdicts(["types 1","run 1","sub 1","sub 1","sub 1"],
    ["Unsupported 41","refused","yes","yes","yes"],
    ["Int64 4142","Int64 4142","open","no","yes"]);
assert.deepEqual(decisions,[null,null,null,["yes","no"],null]);
assert.equal(counted.refused-before,2);
console.log("Five controls: two refusals, one open question, one difference, one exact answer");

const rows = readFileSync(import.meta.dir+"/coverage.tsv","utf8").trim().split("\n").slice(1);
let taken=0, total=0;
for (const row of rows) {
    const [file, used, all] = row.split("\t");
    assert(file.endsWith(".antt") && +used <= +all);
    taken += +used;
    total += +all;
}
assert.deepEqual([rows.length,taken,total],[33,5574,35189]);
console.log("Archived constructor arms:",taken,"taken of",total);
for (const bin of [rc1,rc2]) julia(import.meta.dir,"cases.jl",bin);
