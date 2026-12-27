// Merge completed groups. Reject a partial group or a duplicate ID.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const dir = process.env.EVAL_WORK + "/results/";
type Row = Record<string,string|number> & {id:string,group:string,result:string,reason:string};
const data: Row[] = readdirSync(dir).filter(n => n.endsWith(".json")).map(n => JSON.parse(readFileSync(dir+n,"utf8")));
if (new Set(data.map(r => r.id)).size !== data.length) throw Error("repeated result");
const fields = ["group","id","name","image","revision","result","moves","reason","status","stdout","stderr"];
const table = [fields.join("\t")];
for (const [group, n] of Object.entries({Public:12, Stream:10, Lower:24, Methods:5, Llvm:5})) {
  const all = data.filter(r => r.group === group);
  if (!all.length) continue;
  for (const outside of [true,false]) {
    const rows = all.filter(r => /^D\d+$/.test(r.id) === outside).sort((a,b) => a.id.localeCompare(b.id));
    if (rows.length !== (outside ? n : 20)) throw Error(group+" incomplete");
    const counts: Record<string,number> = {};
    for (const r of rows) {
      counts[r.result] = (counts[r.result] ?? 0) + 1;
      table.push(fields.map(k=>String(r[k]).replace(/[\t\r\n]/g," ")).join("\t"));
    }
    console.log(group, outside ? "examples" : "tests", counts);
  }
}
if (table.length !== data.length+1) throw Error("unexpected data");
writeFileSync(import.meta.dir + "/./table.tsv", table.join("\n")+"\n");
