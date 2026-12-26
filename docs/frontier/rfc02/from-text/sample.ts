// The prompt groups and their names follow yardstick/yardstick.py:61-95.
// Keep the original prompt boundaries. Never mix the example answers into the source.
import { readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { createHash } from "node:crypto";

function dirs(root: string): string[] {
  return [root, ...readdirSync(root, {withFileTypes:true}).filter(e => e.isDirectory()).flatMap(e => dirs(join(root,e.name)))];
}

export function sample(julia: string) {
  const base = join(dirname(realpathSync(julia)), "../share/julia/base");
  const groups: {id:string, name:string, inputs:string[]}[] = [];
  for (const dir of dirs(base).sort()) for (const file of readdirSync(dir).filter(f => f.endsWith(".jl")).sort()) {
    const path = join(dir, file), named = new Map<string,string[]>();
    let i = 0;
    for (const [,space,info,raw] of readFileSync(path, "utf8").matchAll(/^([ \t]*)```jldoctest([^\n]*)\n(.*?)^\1```/gms)) {
      const key = info!.split(";")[0]!.trim() || String(i);
      i++;
      const block = raw!.split("\n").map(x => x.startsWith(space!) ? x.slice(space!.length) : x)
        .join("\n").replaceAll("\\\\","\0").replaceAll("\\$","$").replaceAll('\\"','"').replaceAll("\0","\\");
      const xs: string[] = [];
      let open = false;
      for (const line of block.split("\n")) {
        if (line.startsWith("julia> ")) { xs.push(line.slice(7)); open = true; }
        else if (open && line.startsWith("       ") && line.trim()) xs[xs.length-1] += "\n"+line.slice(7);
        else if (open && !line.trim()) xs[xs.length-1] += "\n";
        else open = false;
      }
      if (xs.length) named.set(key, [...named.get(key) ?? [], ...xs.map(x => x.replace(/\n+$/,""))]);
    }
    for (const [k, inputs] of named) {
      const name = relative(base,path).slice(0,-3).replaceAll("/", "_")+"-"+k.replace(/[^A-Za-z0-9]+/g,"_");
      groups.push({id:"D"+String(groups.length+1).padStart(4,"0"), name, inputs});
    }
  }
  const rows = readFileSync(join(import.meta.dir,"../yardstick/table.tsv"),"utf8").split("\n").filter(l => /^D\d+\t/.test(l));
  if (rows.length !== groups.length || groups.some((g,i) => !rows[i]!.startsWith(g.id+"\t"+g.name+"\t")))
    throw Error("The Julia installation does not match yardstick/table.tsv");
  // Sort by a deterministic random key and take the first 200, without replacement.
  const lot = (id:string) => createHash("sha256").update("from-text-2026-12-26/"+id).digest("hex");
  return groups.sort((a,b) => lot(a.id).localeCompare(lot(b.id))).slice(0,200).sort((a,b) => a.id.localeCompare(b.id));
}
