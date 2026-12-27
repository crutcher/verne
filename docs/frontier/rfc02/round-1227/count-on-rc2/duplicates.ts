// A conservative screen for renamed examples. Ignore comments and spacing
// here only. Never use the comparison key as a program.
import { file, names, original } from "./draw";
const bodies = new Map<string,string>();
const key = (s:string) => s.replaceAll("\n\x01\n","\n").replace(/#[^\n]*/g,"").replace(/\s/g,"");
for (const id in names) bodies.set(key(original(id).toString()),id);
for (const f of file("docs/frontier/rfc02/round-1227/count-on-rc2/draw.tsv").trim().split("\n").slice(1)) {
  const [id,name] = f.split("\t");
  const body = file(process.env.EVAL_WORK+"/in/"+id+".in");
  if (bodies.has(key(body))) console.log(id,name,bodies.get(key(body)));
  bodies.set(key(body),id);
}
