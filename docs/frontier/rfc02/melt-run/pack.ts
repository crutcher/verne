// Run from the staged melt-rattle tree. There is one interning pool
// for ordinary execution and every row of every checked state pattern.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { strict as check } from "node:assert";
import { Graph } from "../one-evaluator/graph";
import { methods } from "./examples";
import { read } from "./wire";
const w = process.env.EVAL_WORK!;
const text = (p:string) => readFileSync(p,"utf8");
const terms = resolve(text(w+"/path"),"..");
const g = new Graph();
const step = g.codeId(terms+"/step"), see = g.codeId(terms+"/see");
const cases = g.read(terms+"/cases");
check.equal(cases.kind,"V");
const image = text("../unknown-inputs/src/ProgramImage.antt");
const zero = g.intern("V","0 0").n;
const table = methods.map(([method,key]) => {
  const type = image.split("typeof⟨"+method+"⟩ = named ")[1].split(" ")[0];
  check(/^\d+$/.test(type));
  const path = w+"/"+key+".wire";
  const rows = text(path).split("\n");
  let i = Number(rows[0])+1;
  const vs = Array.from({length:Number(rows[i++])},()=>rows[i++].split(" "));
  i += 2;
  const ts = Array.from({length:Number(rows[i++])},()=>rows[i++].split(" ").map(Number));
  const ids = new Map<number,number>();
  function value(j:number):number {
    if (ids.has(j)) return ids.get(j)!;
    const [k,x,y] = vs[j];
    check(k==="0" || k==="1");
    const v = g.intern("V", k==="0" ? "0 "+x : "1 "+value(+x)+" "+value(+y)).n;
    ids.set(j,v);
    return v;
  }
  // Keep wire indices for the contract. Drop certificate-only subtrees.
  const used = new Set<number>();
  function visit(j:number) {
    if (used.has(j)) return;
    used.add(j);
    const [k,x,y] = ts[j];
    check(k>=0 && k<=3);
    if (k===3) { check(x<j && y<j); visit(x); visit(y); }
  }
  const blocks = read(path);
  blocks.forEach(b=>visit(b.state));
  // If every constant already has the same address in the running
  // state, even the largest known subtree costs just one visit.
  function sharedVisits(j:number):number {
    const [k,x,y] = ts[j];
    return k===3 ? 1+sharedVisits(x)+sharedVisits(y) : 1;
  }
  console.log(method,sharedVisits(blocks[0].state),"entry visits with every constant shared");
  const trees = ts.slice(0,1+Math.max(...used)).map(([k,x,y],j)=>
    !used.has(j) ? "0 "+zero : k===0 ? "0 "+value(x) : k===3 ? "3 "+x+" "+y : k+" "+x);
  return [type,blocks[0].state,trees.length,...trees].join("\n");
});

writeFileSync(w+"/job",[g.code.length,...g.code,g.data.length,...g.data,step,see,cases.n,table.length,...table].join("\n")+"\n");
const src = process.argv[2];
const out = "runner";
mkdirSync(out+"/src",{recursive:true});
mkdirSync(out+"/proofs",{recursive:true});
for (const file of ["proofs/Lib.antt","proofs/Invariants.antt","src/main.rt","src/measure.rt","BUILD.bazel"]) {
  writeFileSync(out+"/"+file,text(src+"/runner/"+file)
    .replace("// METHODS",methods.map(([,name],i)=>`${i} => ${name}::attempt(rows, n, s),`).join("\n        "))
    .replace("// GUARDS",methods.map(([,name],i)=>
      `${i} => ${name}::enter(black_box(rows), black_box(s)).is_some(),`).join("\n                "))
    .replace("# METHODS",methods.map(([,name])=>`"//docs/frontier/rfc02/melt-rattle/${name}",`).join("\n        ")));
}
