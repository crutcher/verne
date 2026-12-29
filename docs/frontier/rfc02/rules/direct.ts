import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { flags, required, rows, run, work } from "./common";

delete process.env.VERNE_DEV;
const versions = [["RC2","rc2"],["RC1","rc1"]] as const;
for (const [key,tag] of versions) {
  const p = run(work,"version-"+tag,[required(key),...flags,"--version"]);
  if (p.code!==0 || !p.out.includes("1.14.0-"+tag)) throw Error("Wrong "+tag+" executable");
}
for (const r of await rows()) {
  const dir = join(work,r.slug);
  mkdirSync(dir,{recursive:true});
  for (const [key,tag] of versions) run(dir,tag,[required(key),...flags,r.file]);
  for (const mode of ["recursion","machine"]) run(dir,mode,[required("VERNE"),"--"+mode,r.file]);
}
