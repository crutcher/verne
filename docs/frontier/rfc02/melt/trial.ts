// Use the same checks as the previous two draws. Every ticket costs
// one place even if its worker crashes or times out.
import { strict as assert } from "node:assert";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { loadCode } from "./values";
import { term } from "./prepare";
import { readSuite } from "./vectors";
import { tickets, type Witness } from "./screen";
import { measure } from "./measure";

export function selected(w: Witness) {
  const p = readSuite(w.suite).find(p => p.header === w.header && p.roles.join() === w.roles.join());
  assert(p, w.header);
  assert.equal(p.object,w.object);
  return p;
}

const [file, phase, prefix, part, previous] = process.argv.slice(2);
if (import.meta.main) {
  const lot = tickets(file);
  assert.equal(lot.length,20);
  if (prefix === "worker") {
    const index = Number(part);
    const p = selected(lot[index]);
    const { root } = loadCode(term + "/step");
    console.log(JSON.stringify(measure(root,index,phase,p,previous ? 12000 : 2000)));
  } else {
    assert(["numeric","repair"].includes(phase));
    const save = process.env.EVAL_WORK + "/" + prefix + ".jsonl";
    // A separate follow-up only for closed graphs that ran out of moves.
    // Keep the original scores and denominator intact.
    const prior = previous && readFileSync(previous,"utf8").trim().split("\n").map(l => JSON.parse(l));
    if (prior) assert.equal(prior.length,lot.length);
    writeFileSync(save,"");
    for (const [index,w] of lot.entries()) {
      if (part && part !== "all" && index % 2 !== +part) continue;
      if (prior) {
        assert(prior[index].header === w.header && prior[index].phase === phase);
        if (prior[index].first !== "sample move limit") continue;
      }
      const p = Bun.spawnSync(["timeout","-k","2s","598s","bun",import.meta.path,file,phase,"worker",String(index),
        ...(previous ? [previous] : [])],
        {stderr:"inherit"});
      const r = p.success ? JSON.parse(p.stdout.toString())
        : { index, first: p.exitCode === 124 ? "timeout" : "worker exit " + p.exitCode };
      assert.equal(r.index,index);
      appendFileSync(save,JSON.stringify({ ...r, phase, header: w.header, limit: prior ? 12000 : undefined }) + "\n");
      console.log(index+1, w.header.split("(")[0], r.blocks, r.ending, r.first || "melt");
    }
  }
}
