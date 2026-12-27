// Text markers locate candidates. They say nothing about reachability.
// Only the closed expressions accepted by scalar.jl can be evaluated.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const [yard, julia, lib, out] = Bun.argv.slice(2);
const read = (p: string) => readFileSync(p, "utf8");
const files = (d: string) => readdirSync(d).sort();
const explicit = /\b(?:muladd(?:_float)?|fma(?:_float)?|evalpoly)\s*[( ]/;
const decision = /==|!=|[<>≤≥≠≈]|\b(?:isapprox|isequal|iszero|isreal|round|floor|ceil|sign(?:bit)?|sort!?|issorted)\s*\(/;
const old = new Set([319,331,344,347,1214,1221,1597,1613,1680,1684,1831,1880]);
const lines: string[] = [];
for (const [tag,dir] of [["outside",yard+"/in"], ["base",julia+"/base"], ["stdlib",lib], ["test",julia+"/test"]]) {
  let n=0, ne=0, nd=0, e=0, d=0;
  const paths = new Bun.Glob(tag==="outside" ? "*.in" : "**/*.jl").scanSync({cwd:dir,onlyFiles:true});
  for (const p of [...paths].sort()) {
    n++;
    let a=0,b=0;
    for (const [i,raw] of read(resolve(dir,p)).split("\n").entries()) {
      const s = raw.trim().replace(/\t/g," ");
      if (!s || s.startsWith("#")) continue;
      if (explicit.test(s)) a++;
      if (!decision.test(s)) continue;
      b++;
      if (tag==="test" && ((p==="math.jl" && (old.has(i+1) || (i>=655 && i<680))) ||
          (p==="numbers.jl" && i===1775))) continue;
      if (tag==="outside" || /^(@test\s+|julia> )/.test(s))
        lines.push([tag,p,i+1,s].join("\t"));
    }
    ne+=+(a>0); nd+=+(b>0); e+=a; d+=b;
  }
  console.log(tag,{files:n,explicitFiles:ne,decisionFiles:nd,explicitLines:e,decisionLines:d});
}
writeFileSync(out+"/lines.tsv",lines.join("\n")+"\n");
// Decode old notes with their own Names.antt. See yardstick.py:269–275,458–471.
const names=read(yard+"/definition/Names.antt").split("pub data Intrinsic : Type 0 where\n")[1].split(/\n\n|\n--/)[0];
const code=2000+[...names.matchAll(/^  (\S+) : /gm)].findIndex(m=>m[1]==="muladd_float");
if(code<2000) throw Error("Missing intrinsic");
const reached = [];
const notes = files(yard+"/reach").filter(x=>x.endsWith(".json"));
for(const f of notes) {
  const counts=JSON.parse(read(yard+"/reach/"+f));
  let n=0;
  for(const k in counts) if (+k%10000===code) n+=counts[k];
  if(n) reached.push([f.slice(0,-5),n]);
}
console.log("reach",notes.length,code,reached.length,reached.reduce((n,t)=>n+t[1],0));
writeFileSync(out+"/reach.tsv",reached.map(t=>t.join("\t")).join("\n"));
const other=resolve(yard,"../corrected-x86-64/rc1");
const common=files(other).filter(f=>f.endsWith(".json") && Bun.file(yard+"/rc1/"+f).size>0);
let changed=0;
for(const f of common) {
  const [x,y]=[yard+"/rc1",other].map(r=>JSON.parse(read(r+"/"+f)));
  if (JSON.stringify(x)!==JSON.stringify(y)) {
    const streams=[x,y].map(z=>z.map((t:any)=>[t.status,Buffer.from(t.out).toString()]));
    if (f === "C095.json") console.log("C095 output line 7", streams.map(z=>z.map(t=>String(t[1]).split("\n")[6])));
    console.log(f,JSON.stringify(streams[0])===JSON.stringify(streams[1])?"stderr only":"stdout or status changed");
    changed++;
  }
}
console.log("saved common", common.length,"changed",changed);
