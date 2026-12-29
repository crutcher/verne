// Repeat the draw: thirty of the 93 proposed rules in pool.txt. The first word of a line is the list that the rule comes from.
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const seed=readFileSync(join(import.meta.dir,"seed.txt"),"utf8").trim();
const pool=readFileSync(join(import.meta.dir,"pool.txt"),"utf8").trim().split("\n");
if(pool.length<30)throw Error("Too few candidates");
// A finite reproducible byte stream for GNU shuf. Never consult the clock.
const entropy=Buffer.concat(Array.from({length:8},(_,i)=>
  createHash("sha256").update(seed+"\n"+i+"\n").digest()));
const p=Bun.spawnSync(["shuf","-n","30","--random-source=/dev/stdin","-e",...pool],
  {stdin:entropy});
if (p.exitCode!==0) throw Error(p.stderr.toString());
process.stdout.write(p.stdout);
