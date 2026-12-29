import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

export const root = resolve("docs/frontier/rfc02");
export const work = resolve(process.argv[2] || required("EVAL_WORK"));
export const read = (file:string) => readFileSync(file,"utf8");
export const save = (file:string, data:unknown) => writeFileSync(file, JSON.stringify(data,null,2)+"\n");
export function required(key:string) {
  if (!process.env[key]) throw Error("Set "+key);
  return process.env[key]!;
}
export type Entry = {slug:string, verdict:string, answer:string, rc1?:string, rc2?:string,
  program:string, refused?:{code?:string}, issue?:number};
export type Row = Entry & {file:string, id:string};
export async function rows():Promise<Row[]> {
  const path = resolve(required("BOOK"));
  if (path.endsWith(".json")) {
    const files: {slug:string,file:string}[] = JSON.parse(read(path));
    const names = new Set<string>();
    return files.map(({slug,file},i)=>{
      if (!/^[a-z0-9_]+$/.test(slug) || names.has(slug)) throw Error("Invalid slug "+slug);
      names.add(slug);
      return {slug,file,id:"R"+(i+1),program:read(file),answer:"",verdict:"sample"};
    });
  }
  const { TOPICS } = await import(path);
  const seen = new Set<string>();
  return TOPICS.flatMap((t:{entries:Entry[]}) => t.entries).map((e:Entry,i:number) => {
    if (!/^[a-z0-9_]+$/.test(e.slug) || seen.has(e.slug)) throw Error("Invalid slug "+e.slug);
    seen.add(e.slug);
    const file = e.program && resolve(path,"../../../../tests/conformance",e.refused?"unsupported":"run","rule_"+e.slug+".jl");
    if (!file || !existsSync(file) || read(file).replace(/^(?:#[^\n]*\n)+/,"").trimEnd()!==e.program.trim()) throw Error("Check fixture "+file);
    return {...e,file,id:"R"+(i+1)};
  });
}
export const flags = ["-O1","--startup-file=no","--threads=1","-C","x86-64"];
export function run(dir:string, label:string, args:string[], seconds=120) {
  const p = Bun.spawnSync(["nice","-n","19","timeout","-k","5",String(seconds),...args],
    {cwd:dir, maxBuffer:32*1024*1024});
  const r = {code:p.exitCode, out:p.stdout.toString(), err:p.stderr.toString()};
  save(join(dir,label+".json"),r);
  return r;
}
