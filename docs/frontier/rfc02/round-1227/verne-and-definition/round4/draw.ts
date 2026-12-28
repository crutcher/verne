// The recorded move count is the size metric. Sort before inspecting any prompts.
import { readFileSync } from "node:fs"
const [yard, tools] = process.argv.slice(2)
const text = (file:string) => readFileSync(file,"utf8")
const rows = (file:string) => text(file).trimEnd().split("\n").map(l=>l.split("\t"))
const table = (name:string) => rows(yard+"/../main-pace/tables/"+name+".tsv")
const plain = new Set(table("head-plain").filter(r=>r[1]==="refused").map(r=>r[0]))
const earlier = new Set(rows(import.meta.dir+"/../round3/lot.tsv").map(r=>r[1]))
const moves = new Map(rows(tools+"/table-repaired.tsv").map(r=>[r[0],Number(r[3])||Infinity]))
const pool = table("cross").filter(([id,g,a,b])=>
    g==="D" && a==="right" && b==="refused" && plain.has(id) && !earlier.has(id))
const eligible = pool.map(([id])=>{
    const data=text(yard+"/in/"+id+".in")
    const count=data.split("\n\x01\n").filter(s=>s.length!==0).length
    const group=(count>=2?0:2)+(data.includes("[")?0:1)
    return {id,count,group,moves:moves.get(id)??Infinity}
})
eligible.sort((a,b)=>a.group-b.group || a.moves-b.moves || a.id.localeCompare(b.id))
console.error("eligible",pool.length,"groups",[0,1,2,3].map(i=>eligible.filter(x=>x.group===i).length))
for (const v of (process.argv.includes("--rest")?eligible.filter(x=>x.group===0).slice(20):eligible.slice(0,20)))console.log([v.id,v.moves,v.count,v.group].join("\t"))
