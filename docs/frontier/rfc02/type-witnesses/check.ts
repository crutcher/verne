// Checks the proof, and the witnesses in Julia. With --today it also asks our definition about the 30 rows, which takes a minute more.
import {readFileSync, writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {execute,rc1,rc2,flags,model,scratch} from "../check-alone";
const here = import.meta.dir;
const tools = resolve("docs/frontier/rfc02/definition");
model(here);
console.log(execute([rc1,...flags,join(here,"cases.jl"),tools]).trim());
console.log(execute([rc2,...flags,join(here,"bounds.jl")]).trim());
if (process.argv.includes("--today")) {
    const rows = readFileSync(join(tools,"tools/flood-pairs.tsv"),"utf8").split("\n").map((row,i) => ({row, line:i+1}))
        .filter(r => /\tR[12] /.test(r.row));
    const file = join(scratch,"rows.tsv");
    writeFileSync(file,rows.map(r => r.row+"\n").join(""));
    const said = execute([rc1,...flags,join(tools,"tools/questions.jl"),"--pairs",file]);
    const differ = new Set(said.split("\n"));
    const last = said.trim().split("\n").at(-1)!;
    console.log("Our definition today:",last.slice(last.lastIndexOf("tsv: ")+5));
    console.log("The same answer as rc1 in rows",rows.filter(r => !differ.has(r.row)).map(r => r.line).join(", "));
}
