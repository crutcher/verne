// The wrapped answer is evidence about the exporter. Only untouched executions
// decide the comparison. Latin-1 makes path substitution reversible on byte data.
import assert from "node:assert/strict";
import { existsSync, writeFileSync } from "node:fs";
import { corpus, work } from "./corpus";
import { file, sha } from "./draw";

const intentional:Record<string,string> = {
  C095:"One NaN and low bits on out-of-range fptosi (DECISIONS.md:26)",
  U021:"One NaN (DECISIONS.md:26)",
  U023:"One NaN (DECISIONS.md:26)",
  U005:"Bounds checks always run (#2077, DECISIONS.md:30)",
  D0266:"@inbounds still checks the index (DECISIONS.md:30)",
  D0109:"Inference gives Any for the new function (DECISIONS.md:34)",
  D0308:"No collection to clear the weak reference (DECISIONS.md:12)",
};
const addresses:Record<string,string> = {
  D0203:"Task address varies (yardstick/LOG.md:199–200). Also isready is false here, true twice in rc2.",
  D0319:"IdDict key order varies with identity hashes (yardstick/LOG.md:25)",
};
type Observation = {out:string;err:string;status:number;signal:string|null};
type Row = {id:string;program:string;export:string;verdict:string;moves:number|"";reason:string;differs:string;
  ending:string;rc2:string;wrapped:string;previously_unjudged:number;sha256:string};
const read = (path:string) => JSON.parse(file(path));
function compare(p:ReturnType<typeof corpus>[number]):Row {
  const {id,name,body} = p, root = work+"/jobs/"+id, input = root+"/in/"+id+".in";
  const row:Row = {id,program:name,export:"pending",verdict:"pending",moves:"",reason:"not run",differs:"",
    ending:"",rc2:"",wrapped:"",previously_unjudged:Number(p.pending),sha256:sha(body)};
  const result = (verdict:string,reason:string) => ({...row,verdict,reason});
  if (!existsSync(root+"/complete.json")) return existsSync(root) ? result("pending","export incomplete") : row;
  const info = read(root+"/complete.json");
  assert.equal(info.id,id);
  assert.equal(info.sha256,row.sha256);
  const normalize = (b64:string) => Buffer.from(b64,"base64").toString("latin1")
    .replaceAll(input,"<INPUT>").replaceAll(input.replace(process.env.HOME!,"~"),"<INPUT>")
    .replaceAll("program.jl","<INPUT>")
    .replaceAll(root+"/reference","<CWD>").replaceAll(root+"/export","<CWD>").replaceAll(root+"/lowered","<CWD>");
  const refs = (read(root+"/reference.json") as Observation[]).map(r => {
    const out = normalize(r.out), err = normalize(r.err);
    const i = r.status===1 ? err.lastIndexOf("ERROR: LoadError: ") : -1;
    const caught = root+"/witness/caught";
    const type = i<0 ? "" : existsSync(caught) ? file(caught) : "?";
    const end = r.signal ? "signal "+r.signal : type ? "uncaught "+type : "exit "+r.status;
    return {out,err:i<0 ? err : err.slice(0,i),end};
  });
  assert.equal(refs.length,2);
  row.rc2 = [...new Set(refs.map(r=>r.end))].join(" / ");
  if (info.log.startsWith("CANT ")) {
    row.export="no";
    const reason = info.log.slice(5).trim();
    return result("no image",reason==="the exporter ended with time:" ? "export timed out in 1000 s" : reason);
  }
  assert(info.log.startsWith("OK "));
  row.export="yes";
  if (!existsSync(root+"/answer.json")) return result("pending","exported, evaluation incomplete");
  const a = read(root+"/answer.json");
  if (a.failed) return result("no answer",a.failed.replace(/^Error: /,""));
  row.wrapped=a.wrapped.verdict;
  row.moves=a.wrapped.moves;
  assert(Number.isInteger(row.moves) && +row.moves>=0 && +row.moves<=20_000_000);
  const stop = a.ending.startsWith("some (stops "), partial = stop || a.ending==="none";
  const code = a.ending.match(/^some \(exits (\d+)\)$/)?.[1];
  row.ending = stop ? "stop" : partial ? "none" : code ? "exit "+(BigInt(code)%256n) :
    a.ending.startsWith("some (returned ") ? "exit 0" :
    a.ending.startsWith("some (uncaught ") ? "uncaught "+(a.type ?? "?") : "unknown";
  const misses = [];
  for (const key of ["out","err"] as const) {
    const got = normalize(a[key]);
    if (refs.some(r => partial ? !r[key].startsWith(got) : r[key]!==got)) misses.push("std"+key);
  }
  if (!partial && refs.some(r => r.end!==row.ending || r.end.includes("?"))) misses.push("ending");
  row.differs = misses.join("+");
  if (stop) return result("stop",a.wrapped.reason.replace(" (different stdout prefix)",""));
  if (partial) return result(a.wrapped.verdict,a.wrapped.reason);
  if (addresses[id]) return result("address",addresses[id]);
  if (refs.some(r=>r.end.startsWith("signal ") || r.end.includes("?")) || row.ending.includes("?"))
    return result("unresolved","reference or exception type unavailable");
  if (JSON.stringify(refs[0])!==JSON.stringify(refs[1])) return result("unstable","rc2 runs differ");
  if (row.differs==="stdout" && intentional[id]) return result("intentional",intentional[id]);
  return misses.length ? result("differs",row.wrapped==="right" ? "wrapper agrees, untouched file differs" : "untouched file differs") : result("right","");
}
function table(rows:Row[]) {
  const cells = (values:unknown[]) => values.map(x => String(x).replace(/[\r\t\n]+/g," ")).join("\t")+"\n";
  return cells(Object.keys(rows[0])) + rows.map(r => cells(Object.values(r))).join("");
}
const programs = corpus(), rows = programs.map(compare);
const old = rows.slice(0,1163), fresh = rows.slice(1163), pending = old.filter(r=>r.previously_unjudged);
const totals = (group:Row[]) => Object.fromEntries(Object.entries(Object.groupBy(group,r=>r.verdict)).map(([k,v])=>[k,v!.length]));
console.log("old",totals(old),"fresh",totals(fresh),"previously unjudged",totals(pending));
const folder = process.argv.includes("--publish") ? "docs/frontier/rfc02/round-1227/count-on-rc2" : work;
writeFileSync(folder+"/table.tsv",table(old));
writeFileSync(folder+"/fresh200.tsv",table(fresh));
