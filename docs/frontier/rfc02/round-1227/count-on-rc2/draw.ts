// Reconstruct the draw without executing the inputs. A named doctest can span several blocks.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

export const yard = process.env.YARD ?? process.env.HOME + "/src/crutcher/verne-yardstick/corrected";
const manual = (process.env.JULIA_SOURCE ?? "/opt/src/julia-1.14.0-rc1") + "/doc/src/manual";
export const seed = "stops-count/1.14.0-rc2/2026-12-27";
export const sha = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");
export const file = (p: string) => readFileSync(p, "utf8");
export const names: Record<string, string> = JSON.parse(file(yard + "/names.json"));
export const original = (id: string) => readFileSync(yard + "/in/" + id + ".in");
const sep = "\n\x01\n";
const key = (s: string) => sha(s.replaceAll(sep, "\n").trim());
const compact = (s: string) => s.replaceAll(sep,"\n").replace(/#[^\n]*/g,"").replace(/\s/g,"");
type Candidate = { name: string; body: string; rank: string };
function examples() {
  const docs: Record<string,string> = {};
  for (const f of readdirSync(manual).sort()) {
    if (!f.endsWith(".md") || /^(running-external-programs|networking-and-streams|distributed-computing|calling-c-and-fortran-code|multi-threading|asynchronous-programming)\.md$/.test(f)) continue;
    let index = 0;
    for (const [, indent, label, body] of file(manual + "/" + f).matchAll(/^([ \t]*)```jldoctest([^\n]*)\n([\s\S]*?)^\1```/gm)) {
      const name = "manual/" + f + "/" + (label.split(";")[0].trim() || "#" + index);
      index++;
      const inputs: string[] = [];
      let open = false;
      for (const raw of body.split("\n")) {
        const line = raw.startsWith(indent) ? raw.slice(indent.length) : raw;
        if (line.startsWith("julia> ")) { inputs.push(line.slice(7)); open = true; }
        else if (open && (line.startsWith("       ") || !line.trim())) inputs[inputs.length-1] += "\n" + (line.trim() ? line.slice(7) : "");
        else open = false;
      }
      for (const input of inputs) docs[name] = (docs[name] ?? "") + input.replace(/\n+$/, "") + sep;
    }
  }
  return docs;
}
export function draw() {
  const taken = new Set(Object.keys(names).map(id => key(original(id).toString())));
  const used = new Set(Object.keys(names).map(id => compact(original(id).toString())));
  const old = new Set(Object.values(names).map(n => n.split("/").pop()));
  const scripts: Record<string,string> = {};
  for (const dir of ["run", "unsupported"]) {
    const path = "tests/conformance/" + dir;
    for (const f of readdirSync(path).sort()) if (f.endsWith(".jl") && !old.has(f.slice(0,-3)))
      scripts[dir + "/" + f.slice(0,-3)] = file(path + "/" + f);
  }
  function pick(source: Record<string,string>, n: number, prefix: string) {
    const pool: Candidate[] = [];
    for (const [name,body] of Object.entries(source)) {
      if (taken.has(key(body))) continue;
      taken.add(key(body));
      pool.push({name,body,rank:sha(seed + "\n" + name)});
    }
    const ranked = pool.sort((a,b) => a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0)
      .map((entry,i) => ({...entry, id:prefix + String(i+1).padStart(3,"0")}));
    const eligible = ranked.filter(({body}) => {
      const k = compact(body);
      if (!k || used.has(k)) return false;
      used.add(k);
      return true;
    });
    console.log(prefix, eligible.length, "eligible,", n, "drawn");
    assert(eligible.length >= n);
    return eligible.slice(0,n);
  }
  return [...pick(scripts,39,"F"), ...pick(examples(),161,"DM")];
}
export const manifest = (rows: ReturnType<typeof draw>) => "id\tprogram\tsha256\tdraw_sha256\n" +
  rows.map(x => [x.id,x.name,sha(x.body),x.rank].join("\t")+"\n").join("");
if (import.meta.main) writeFileSync("docs/frontier/rfc02/round-1227/count-on-rc2/draw.tsv", manifest(draw()));
