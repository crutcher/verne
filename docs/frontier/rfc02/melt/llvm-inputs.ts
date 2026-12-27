// Request one Julia disassembly per successful dispatch. Include
// the graphs whose only first stop was the primary move limit.
import { readFileSync } from "node:fs";
import { tickets } from "./screen";
const dir = process.argv[2];
const seen = new Set<string>();
for (const [letter,key] of [["F","blind"],["F","fit"],["S","test"]]) {
  const lot = tickets(letter === "F" ? "first.jsonl" : "second.jsonl");
  for (const line of readFileSync(dir + "/" + key + ".jsonl","utf8").trim().split("\n")) {
    const r = JSON.parse(line), w = lot[r.index];
    if (r.first && r.first !== "sample move limit" || seen.has(w.header)) continue;
    seen.add(w.header);
    console.log([letter + (r.index+1), w.header.split(" ").at(-1),r.name,w.roles.join(",")].join("\t"));
  }
}
