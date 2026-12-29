// The candidate streams are proof goals. They never enter the library.
// Reject the whole batch on an unexpected failure. Keep a clean theorem
// for every counted result, including the exception type on a throw.
import { join } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { read, rows, save, work } from "../common";
import { prepare } from "../../from-text/project";
import { prove } from "../../from-text/count";
import { stages, type Answer } from "../../from-text/claims";
import { candidate } from "../../from-text/from-text";
import { withException } from "../../from-text/corpus";
// Where the book and a host could differ, ask for the book result first.
// Test names occur only in this list of conjectures.
function proposed(slug:string, out:string) {
  const receiver=slug.match(/^receiver(\d+)$/);
  if (receiver) return Number(receiver[1])%2?"3\n":"4\n";
  const late=slug.match(/^late(\d+)$/);
  if (late) return ["2","2","2","2","1","1","1","1","2","2","5","2"][Number(late[1])-1]+"\n";
  const index=slug.match(/^index(\d+)$/);
  if (index) return ["1","1","1","1","1","0","2","2","1","1","1","1"][Number(index[1])-1]+"\n";
  switch (slug) {
    case "mutable10": return "3\n";
    case "mutable11": return "4\n";
    case "mutable12": return "2\n";
    case "alias7": return "true\n";
    case "alias10": return "false\n";
    case "ratio8": return "1.0\n";
    case "ratio9": return "0.9999999999999999\n";
    case "update3": return "52\n";
    case "update4": return "4\n";
    case "catch10": return "false\n";
    default: return out;
  }
}

const dir=process.env.PROJECT ?? prepare(false,true);
console.error("Project", dir);
const list=await rows();
const filter=new RegExp("^(?:"+(process.argv[3]||".*")+")$");
const batch=list.filter(r=>filter.test(r.slug)).map(r=>{
  const a=JSON.parse(read(join(work,r.slug,"rc2.json")));
  const x={id:"File"+r.slug,slug:r.slug,name:r.file,src:readFileSync(r.file),fuel:60000};
  const out=r.verdict==="sample"?proposed(r.slug,a.out):r.answer+"\n";
  let answer:Answer={status:a.code,out:[...Buffer.from(out)],err:[...Buffer.from(a.err)]};
  // An out-of-range second read could change a normal ending into a
  // throw. Ask for successful execution independently of the host.
  if (/^bounds([1-9]|10|11)$/.test(r.slug)) {
    answer={status:0,out:Number(r.slug.slice(6))<3?[]:[50,10],err:[]};
  }
  if (answer.status===1 || !candidate(x,answer)) answer=withException(dir,x,answer);
  return {...x,stage:"limit",verdict:"unproved",answer,reference:a.out};
});

function exact(x:typeof batch[number]) {
  return x.verdict==="equal" || x.verdict==="equal_before_report";
}
function report() {
  for (const x of batch) {
    const ok=exact(x);
    save(join(work,x.slug,process.argv[4]==="compact"?"compact.json":"text.json"),{
      stage:x.stage,verdict:x.verdict,
      out:ok ? Buffer.from(x.answer.out).toString():undefined,
      err:ok && !x.answer.status ? Buffer.from(x.answer.err).toString():undefined,
      caught:ok && x.answer.status ? x.answer.caught ??
        Buffer.from(x.answer.err).toString().match(/LoadError: (\w+)/)?.[1] : undefined
    });
  }
}
console.error("Testing",batch.length);
prove(dir,batch,1);
report();
const other=batch.filter(x=>!exact(x) && Buffer.from(x.answer.out).toString()!==x.reference);
for (const x of other) x.answer.out=[...Buffer.from(x.reference)];
prove(dir,other,1);
report();
const missing=batch.filter(x=>!exact(x));
console.error("Checked",batch.length-missing.length,"Remaining",missing.map(x=>x.slug).join(" "));
if (missing.length) {
  const trial=stages(dir,missing,1);
  writeFileSync(join(dir,"stage-"+missing[0]!.id+".log"),trial.log);
  if (!trial.ok && (!trial.log.includes("more than 32000000 steps") ||
    trial.log.split("\n").some(s=>s.startsWith("error:") && !s.includes("search")) ||
    missing.some(x=>!trial.found.has(x.id) && !trial.log.includes("stage_"+x.id+" = search"))))
    throw Error("Unexpected stage failure in "+dir);
  for (const x of missing) x.stage=trial.found.get(x.id)??"limit";
  report();
  console.error(missing.map(x=>x.slug+"="+x.stage).join(" "));
}
