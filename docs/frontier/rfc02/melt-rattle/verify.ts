// Give the checker and the printer the very same bytes. Compare each
// generated file with the source that goes to Bazel.
import { strict as check } from "node:assert";
import { appendFileSync, copyFileSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { Graph } from "../one-evaluator/graph";
import { generate } from "./generate";
import { examples, methods } from "./examples";
import { graph } from "./graph";
import { read, type Block } from "./wire";
import { anchor } from "./image";
import { project, check as checkProofs } from "./prepare";

const w=process.env.EVAL_WORK!, here=import.meta.dir;
const [bench,flag]=process.argv.slice(2);
const out=flag==="--write" ? here : w+"/generated";
const starts=readFileSync(w+"/path","utf8");
const inputs=new Map<string,Block[]>();
// The checker accepts many possible steps. Check that the supplied step
// is the table for the watched term and that the input is thread-zero
// quiet. This comparison still relies on the normal-form reader in Graph.
const expected=new Graph();
const step=expected.codeId(w+"/watched-term/step");
const zero=expected.intern("V","0 0").n;
const pair=expected.intern("V",`1 ${zero} ${zero}`).n;
const quiet=expected.intern("V",`1 ${zero} ${pair}`).n;
function header(bytes:Buffer) {
  const rows=bytes.toString().split("\n");
  const values=1+Number(rows[0]);
  check(values>expected.code.length);
  expected.code.forEach((row,i)=>check.equal(rows[i+1],row,"code row "+i));
  const start=values+1+Number(rows[values]);
  check(start>values+expected.data.length);
  expected.data.forEach((row,i)=>check.equal(rows[values+i+1],row,"quiet row "+i));
  check.equal(rows[start],String(step));
  check.equal(rows[start+1],String(quiet));
}
for (const [method,key] of methods) {
  const wire=w+"/"+key+".wire";
  const bytes=readFileSync(wire);
  header(bytes);
  const verdict=Bun.spawnSync([bench],{stdin:bytes,stderr:"inherit"});
  check(verdict.success && verdict.stdout.toString()==="1\n","checker did not accept "+method);
  generate(key,wire,out);
  const bs=read(wire);
  inputs.set(key,bs);
  console.log(method,bs.length,"blocks accepted");
}
examples(inputs,out);
const trial=graph(inputs.get("sum")!,true);
if (out===here) writeFileSync(here+"/src/Trial.antt",trial);
else {
  check.equal(readFileSync(here+"/src/Trial.antt","utf8"),trial,"trial differs");
  for (const file of readdirSync(out,{recursive:true,withFileTypes:true})) if (file.isFile()) {
    const path=file.parentPath+"/"+file.name;
    check(readFileSync(path).equals(readFileSync(here+path.slice(out.length))),"regenerate "+path);
  }
}
const last=project();
for (const [method,key] of methods) {
  const module=anchor(last,starts,w+"/"+key+".wire",method,key,out);
  console.log("Check",module+".from-image");
}
// One case of Join.joined with a guard that hits.
copyFileSync(here+"/Used.antt",last+"/src/Used.antt");
appendFileSync(last+"/src/Lib.antt","pub mod Used\n");
checkProofs(last);
