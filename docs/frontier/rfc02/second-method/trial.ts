// Invoke twice from empty directories. The target statement is read only at
// verification. Emit sees just the endpoint and the installed image.
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { derive, verify } from "./derive";
import { lower } from "./lower";
import { read, stage, write } from "./stage";

const seconds = (start: number) => ((performance.now() - start)/1000).toFixed(3);
function once(name: string, types: string, target?: string, source?: string) {
  const begin = performance.now();
  const p = stage(source);
  const setup = seconds(begin);
  console.log(name, p.dir, "setup", setup);
  const start = performance.now();
  const { f, proof } = derive(p, name, types);
  const scan = seconds(start);
  console.log("event", f.event, "world", f.world, "moves", f.moves, "pc", f.pc, f.result);
  const row = target ? lower(f, p.from) : undefined;
  if (row) p.put("Row", row.files["specs/" + row.name + ".antt"]!.replace("Rattle.jump.specs.Rule", "trial.Rule"));
  const t = performance.now();
  verify(p, target);
  const check = seconds(t);
  const files: Record<string, string> = { "Facts.antt": proof, ...row?.files };
  for (const [path, text] of Object.entries(files)) {
    const file = p.dir + "/out/" + path;
    mkdirSync(dirname(file), {recursive: true});
    write(file, text);
  }
  console.log("derive", scan, "check", check, "seconds");
  return { p, f, files, row };
}

export function trial(name: string, types: string, target?: string, source?: string) {
  const a = once(name, types, target, source), b = once(name, types, target, source);
  if (Object.keys(a.files).join() !== Object.keys(b.files).join()) throw Error("different file lists");
  for (const path of Object.keys(a.files)) {
    if (read(a.p.dir + "/out/" + path) !== read(b.p.dir + "/out/" + path))
      throw Error("different bytes in " + path);
  }
  console.log(name, Object.keys(a.files).length, "identical files");
  return a;
}

if (import.meta.main) {
  const [name, types, target, source] = process.argv.slice(2);
  trial(name!, types!, target || undefined, source);
}
