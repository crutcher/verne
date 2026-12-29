// Join processes by the ordered question. In particular, never turn a
// failed call replay into a pass using the answer to a subtype query.
import { readFileSync } from "node:fs"
const [dir,draw] = Bun.argv.slice(2)
const lines = (f: string) => readFileSync(dir+"/"+f,"utf8").trimEnd().split("\n").filter(Boolean)
const rows = (f: string) => lines(f).map(s=>s.split("\t"))
const records = lines("decisions.jsonl").map(s=>JSON.parse(s))
const answers = rows("answers.tsv")
const previous = draw === "old" ? lines("baseline") : []
const ledger = draw === "old" ? readFileSync(import.meta.dir+"/ledger.tsv","utf8").trimEnd()
    .split("\n").map(s=>s.split("\t")).filter(s=>s[0]==="second") : []
const assert = (ok: boolean, id: string) => { if (!ok) throw Error("audit failed at "+id) }
assert(records.length === (draw === "old" ? 240 : 100) && answers.length===records.length,draw)
const negative = records.filter(r=>r.result === "no")
for (const order of ["forward","reverse"]) {
    const hits = rows(order)
    if (order === "reverse") hits.reverse()
    assert(hits.length===negative.length, order)
    hits.forEach(([idx,dir,name,l,r],k) => {
        const p = negative[k]
        assert(+idx===p.idx && dir===p.direction && name===p.name && l==="true" && r==="false",order+idx+dir)
    })
}
const summary = ["pair\tside\tgroup\tfunction\tearlier\tnow\trc2\ttheorem or call or obstacle"]
records.forEach((p,k) => {
    const [idx,side,answer] = answers[k], id = idx+side
    assert(+idx===p.idx && +idx===1+Math.floor(k/2) && side===p.direction && side===(k%2?"ba":"ab"),id)
    assert(answer==="true" || answer==="false",id)
    if (ledger.length) {
        const row = ledger[p.idx-1]
        assert(row[1]===idx && row[2]===p.name && row[3+k%2].split(" ")[0]===previous[k],id+" baseline")
        assert(previous[k]==="open" || previous[k]===p.result,id+" regression")
    }
    p.rc = answer==="true" ? "yes" : "no"
    summary.push([idx,side,p.group,p.name,previous[k]??"-",p.result,p.rc,
        p.result==="no" ? "("+p.expr+")" : p.result==="yes" ? draw+id : p.issue].join("\t"))
    if (p.result!==p.rc) console.log(draw,id,p.name,p.result,p.rc,p.issue??p.expr??"")
})
await Bun.write(dir+"/results.tsv",summary.join("\n")+"\n")
function count(label:string, rs:typeof records) {
    const n = (s:string)=>rs.filter(p=>p.result===s).length
    console.log(draw,label,rs.length,"yes",n("yes"),"no",n("no"),"open",n("open"),
        "disagree",rs.filter(p=>p.result!=="open" && p.rc!==p.result).length)
}
count("total",records)
for (const g of ["arity","overlap"]) count(g,records.filter(p=>p.group===g))
if (draw==="old") count("old gaps",records.filter((_,k)=>previous[k]==="open"))
else {
    count("Base",records.filter(p=>p.name.startsWith("Base/")))
    count("stdlib",records.filter(p=>!p.name.startsWith("Base/")))
}
