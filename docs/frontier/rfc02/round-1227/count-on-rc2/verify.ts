// Check each winning row independently from the recorded bytes. Also print
// the few streams that need a human look for paths or literal addresses.
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { corpus, work } from "./corpus";
import { file, sha } from "./draw";

const publish = process.argv.includes("--publish");
const folder = publish ? "docs/frontier/rfc02/round-1227/count-on-rc2" : work;
const source = corpus();
const parse = (f:string,n:number) => {
  const data = file(folder+"/"+f+".tsv").trimEnd().split("\n").map(l => l.split("\t"));
  const header = data.shift()!;
  assert.equal(data.length,n);
  return data.map(cells => {
    assert.equal(cells.length,header.length);
    return Object.fromEntries(header.map((k,i)=>[k,cells[i]]));
  });
};
const rows = [...parse("table",1163), ...parse("fresh200",200)];
const read = (p:string) => JSON.parse(file(p));
const buf = (s:string) => Buffer.from(s,"base64");
let raw = 0, total = 0, exceptions = 0, complete = 0;
const normalized:string[] = [], hex:string[] = [], different:string[] = [];
const counts = new Map<string,number[]>();
const apart = ["id\tprogram\tverdict\tdiffers\treason"];
for (let i=0;i<rows.length;i++) {
  const r = rows[i], p = source[i], id = p.id, home = work+"/jobs/"+id;
  assert.deepEqual([r.id,r.program,r.sha256,r.previously_unjudged],[id,p.name,sha(p.body),String(Number(p.pending))]);
  const why = r.verdict+"\t"+r.reason;
  if (r.verdict!=="right") {
    const c = counts.get(why) ?? [0,0,0];
    c[Number(p.fresh)]++;
    if (p.pending) c[2]++;
    counts.set(why,c);
  }
  if (["intentional","address"].includes(r.verdict))
    apart.push([id,p.name,r.verdict,r.differs,r.reason].join("\t"));
  if (r.verdict==="pending") {
    if (publish) {
      assert(!existsSync(home+"/answer.json"),id);
      assert.equal(existsSync(home),r.reason!=="not run",id);
      assert.equal(existsSync(home+"/complete.json"),r.export==="yes",id);
      if (r.export==="yes") assert(existsSync(home+"/project/src/"+id+"Image.antt"),id);
    }
    continue;
  }
  if (publish) assert(!existsSync(home+"/project/src/"+id+"Image.antt"),id);
  assert(p.body.equals(readFileSync(home+"/in/"+id+".in")),id);
  const log = file(home+"/logs/"+id+".export");
  assert.equal(r.export,log.startsWith("OK ") ? "yes" : "no");
  const refs = read(home+"/reference.json");
  assert.equal(refs.length,2);
  if (r.export==="no") { assert.equal(r.verdict,"no image"); continue; }
  const a = read(home+"/answer.json");
  if (a.failed) { assert.equal(r.verdict,"no answer"); continue; }
  assert.equal(a.wrapped.moves,Number(r.moves));
  assert.equal(a.wrapped.verdict,r.wrapped);
  complete++;
  if (r.differs || r.wrapped!=="right" && r.verdict==="right") different.push(id+"/"+r.differs);
  if (r.verdict!=="right") continue;
  assert(!r.differs && !r.reason && r.rc2===r.ending,id);
  const caught = a.ending.startsWith("some (uncaught ");
  const code = a.ending.match(/^some \(exits (\d+)\)$/);
  assert(caught || code || a.ending.startsWith("some (returned "),id);
  if (caught) {
    assert(a.type && a.type===file(home+"/witness/caught"),id);
    assert.equal(read(home+"/probe.json").status,0);
    exceptions++;
  }
  let same = true;
  for (const ref of refs) {
    assert(!ref.signal,id);
    assert.equal(ref.status,caught ? 1 : code ? Number(BigInt(code[1])&255n) : 0,id);
    let err = buf(ref.err);
    if (caught) {
      const off = err.lastIndexOf("ERROR: LoadError: ");
      assert(off>=0,id);
      err = err.subarray(0,off);
    }
    if (!buf(a.out).equals(buf(ref.out)) || !buf(a.err).equals(err)) same=false;
  }
  if (/0x[0-9a-fA-F]{12,16}/.test(buf(a.out).toString()+buf(a.err).toString())) hex.push(id);
  if (same) raw++;
  else normalized.push(id);
  total++;
}
console.log({complete,total,raw,exceptions,normalized,hex,different});
const lines = [...counts].sort(([a,x],[b,y])=>y[0]+y[1]-x[0]-x[1]||a.localeCompare(b))
  .map(([k,c])=>c.join("\t")+"\t"+k);
const to = publish ? "docs/frontier/rfc02/round-1227/count-on-rc2" : work;
writeFileSync(to+"/blockers.tsv",["original\tfresh\tof_original_previously_unjudged\tverdict\treason",...lines].join("\n")+"\n");
writeFileSync(to+"/exceptions.tsv",apart.join("\n")+"\n");
