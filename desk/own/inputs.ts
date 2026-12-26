// Restore the yardstick's original numbering. The conformance folders have grown.
import {mkdirSync, readFileSync, writeFileSync} from "node:fs"
const work = process.env.EVAL_WORK!
const table = readFileSync("docs/frontier/rfc02/yardstick/table-repaired.tsv", "utf8")
const raw = JSON.parse(readFileSync(work + "/raw/names.json", "utf8"))
const names:Record<string,string> = {}
mkdirSync(work + "/in", {recursive:true})
for (const row of table.trimEnd().split("\n")) {
  const [id, name, , moves] = row.split("\t")
  if (!/^\d+$/.test(moves)) continue
  if (id.startsWith("D") && raw[id] !== name) throw Error(id+" "+name+" "+raw[id])
  const input = id.startsWith("D") ? readFileSync(work+"/raw/in/"+id+".in") :
    Bun.spawnSync(["git", "show", "5d2c9b0e:tests/conformance/"+name+".jl"]).stdout
  if (!input.length || names[id]) throw Error(id)
  names[id] = name
  writeFileSync(work+"/in/"+id+".in",input)
}
console.log(Object.keys(names).length)
writeFileSync(work+"/names.json",JSON.stringify(names,null,2))
