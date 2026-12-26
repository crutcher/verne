// Count source names once. The only positive evidence used here is a
// generated worker with a successful return, even if it also refuses.
// Never infer that every input works from a nonempty piece of code.
import {writeFileSync} from "node:fs"
import {j,reach,sig,data,tail} from "../../same-state/gen/core"
import {variant} from "./data"
import {short} from "./terms"
type Row={k:string,id:string,body:string}
export function coverage(home:string,workers:Row[]){
    const all=[...reach(["Step.move","Choice.ours","Run.booted"].map(j))]
        .filter(k=>k.startsWith('"julia.')&&!k.includes("@")).sort()
    const byId=new Map(workers.map(row=>[row.id,row.body]))
    function calls(...roots:string[]){
        const seen=new Set(roots)
        for(const id of seen){
            const body=byId.get(id)
            if(!body)throw Error("Missing worker "+id)
            for(const m of body.matchAll(/\b(\w+)\(depth - 1/g))seen.add(m[1])
        }
        return seen
    }
    const move=calls("Step_move"), boot=calls("Run_booted")
    const lines=["name\tkind\tworker\tgenerated call path\tsuccess branches in"]
    const counts=new Map<string,number>()
    for(const k of all){
        const jobs=workers.filter(row=>row.k==k)
        const yes=jobs.filter(row=>row.body.includes("return Some(")||/return \w+\(depth - 1/.test(row.body))
        const kind=sig.get(k)!.includes("→")?"function":"constant"
        const why=yes.length?"emitted":jobs.length?"refuses":"no worker"
        const where=!yes.length?"-":yes.some(w=>move.has(w.id))?"move":yes.some(w=>boot.has(w.id))?"boot only":"separate"
        const key=kind+" / "+why+" / "+where
        counts.set(key,(counts.get(key)??0)+1)
        lines.push([short(k),kind,why,where,yes.map(j=>j.id).sort().join(" ")||"-"].join("\t"))
    }
    writeFileSync(home+"/coverage.tsv",lines.join("\n")+"\n")
    for(const [k,v] of counts)console.log(k,v)
    // Count cases at the public entry, before recognition of arguments.
    // A branch is not a proof of coverage of every application.
    const rows=["enum\tconstructor\tperform worker\tbranch"]
    for (const [d,id] of [["Builtin","Calls_builtin"],["Foreign","Calls_foreign"],["Intrinsic","Intrinsics_intrinsic"]]){
        const body=byId.get(id)!
        let n=0
        for (const c of data.get(j("Names."+d))!){
            const arm=body.split("\n        JNames_"+d+"::"+variant(c.key)+" => {")[1]?.split("\n        }")[0]
            const yes=arm?.includes("return Some(")
            if(yes)n++
            rows.push([d,tail(c.key),id,yes?"emitted":"refuses"].join("\t"))
        }
        console.log(id,n,"branches")
    }
    writeFileSync(home+"/entries.tsv",rows.join("\n")+"\n")
}
