// A row counts only after building the linked command and getting a yes
// for the whole batch of comparisons on the original graph.
import { strict as check } from "node:assert";
import { readFileSync } from "node:fs";

const w = process.env.EVAL_WORK!;
const exe = process.argv[2];
const json = (f: string) => JSON.parse(readFileSync(w + "/" + f + ".json","utf8"));
const before = new Map(readFileSync(w+"/before.tsv","utf8").trim().split("\n").map(line => {
  const [i,name,blocks,reason] = line.split("\t");
  return ["blind"+i,{ name,blocks,reason }];
}));
const picks = json("picks");
check.equal(before.size,25);
check.equal(picks.length,35);
const results = [];
for (const {key,name,blocks,group,index} of picks) {
  const t = json(key);
  check(t.key === key && t.cases > 0 && t.moves > 0);
  const b = before.get(key);
  if (group === "blind") check(b?.name === name && Number(b?.blocks) === blocks && b?.reason !== "printed");
  const data = Buffer.concat(["wire","trials"].map(ext => readFileSync(w + "/" + key + "." + ext)));
  const p = Bun.spawnSync([exe],{stdin:data,stderr:"inherit"});
  check(p.success && p.stdout.toString() === "1\n", key + " failed to load or disagreed");
  console.error(key,name,"linked and matched",t.cases);
  results.push({ ...t, group, index, name, blocks, before: b?.reason });
}
console.log("# The wide graphs\n");
console.log("The first stop is the old printer's first diagnostic. It wrote no blind function.");
console.log("Each new function passed its Rattle build, loaded the checked graph and");
console.log("matched every comparison. A case compares the count and the whole state at");
console.log("one input and budget. Moves and heap changes count the reference trace once");
console.log("per input, regardless of the number of budgets. See [README.md](README.md).");
for (const group of ["blind","controls"]) {
  const part = results.filter(t => t.group === group);
  const sum = (k:string) => part.reduce((n,r) => n+r[k],0);
  console.log("\n## "+(group === "blind" ? "Blind draw" : "Controls")+"\n");
  console.log("| Row | Method | Blocks | First stop | Printed | Proved | Cases | Moves | Heap changes | Aliased inputs |");
  console.log("|---:|---|---:|---|---|---|---:|---:|---:|---:|");
  for (const t of part) {
    console.log(`| ${t.index+1} | \`${t.name}\` | ${t.blocks} | ${t.before ?? "—"} | yes | yes | ${t.cases} | ${t.moves} | ${t.writes} | ${t.aliases} |`);
  }
  console.log(`| | **Total** | ${sum("blocks")} | | ${part.length} | ${part.length} | ${sum("cases")} | ${sum("moves")} | ${sum("writes")} | ${sum("aliases")} |`);
}
