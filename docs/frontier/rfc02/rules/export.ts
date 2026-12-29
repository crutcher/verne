// Follow yardstick/lower.jl and wrapped.jl. Keep top-level scope and give
// each file its own Julia process, image, log and AnTT project.
import { mkdirSync, writeFileSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { flags, read, required, root, rows, run, work, type Row } from "./common";

function exportOne(r:Row) {
  const dir = join(work,r.slug), src = join(dir,"src");
  mkdirSync(src,{recursive:true});
  const j = [required("JULIA"),...flags];
  const path = join(dir,r.id+".jls"), wrapper = join(dir,r.id+".jl");
  copyFileSync(r.file,join(dir,"input.jl"));
  const l = run(dir,"lower",[...j,join(root,"yardstick/lower.jl"),r.file,path]);
  if (/^CANT /m.test(l.err) || l.code!==0) return;
  writeFileSync(wrapper, read(join(root,"yardstick/wrapped.jl"))
    .replace("@DOCS@","false").replace("@PATH@",JSON.stringify(path)));
  run(dir,"export",[...j,join(root,"definition/tools/script.jl"),"--batch",wrapper,src],Number(process.env.EXPORT_SECONDS ?? 120));
}
const list = await rows();
const [lane,total] = (process.argv[3] || "0/1").split("/").map(Number);
for (const [i,r] of list.entries()) if (i%total===lane) {
  console.error(new Date().toISOString(),r.slug);
  exportOne(r);
}
