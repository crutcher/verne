// Each line must be accounted for exactly once and in the requested order.
// Keep human-readable decisions small. The full trees and covers remain in
// the work directory and are printed on demand by show.ts.
import { readFileSync } from "node:fs"
const root = Bun.argv[2]
const read = (dir: string, file: string) =>
    readFileSync(root+"/"+dir+"/"+file,"utf8").trimEnd().split("\n")
const certificates = (dir: string) => read(dir,"certificates.jsonl").map(x => JSON.parse(x))
const names = new Set<string>()
const ledger = ["draw\trow\tfunction\tab\tba\tlate-ab\tlate-ba"]
const late = certificates("trial")
function answer(x: any) {
    return x.result === "no" ? "no ("+x.expr+")" : x.result
}
for (const dir of ["first","second","trial"]) {
    const rows = certificates(dir)
    if (rows.length !== 240) throw Error("missing certificate")
    for (const file of dir === "trial" ? ["calls"] : ["calls","shared"]) {
        const expected = read(dir, file+".tsv")
        const forward = read(dir, file+"-forward.tsv")
        const reverse = read(dir, file+"-reverse.tsv").reverse()
        if (expected.length !== forward.length || forward.join("\n") !== reverse.join("\n"))
            throw Error("order dependence in "+dir+"/"+file)
        let settled = 0
        const unique = new Set<number>()
        for (const [k, text] of forward.entries()) {
            const [id,side,name,hit,other] = text.split("\t")
            const q = (+id-1)*2
            const row = rows[q+Number(side==="ba")]
            if (!expected[k].startsWith(id+"\t"+side+"\t") || name !== row.name ||
                hit !== "true" || other !== String(file==="shared")) throw Error("bad replay "+text)
            if (file === "calls") {
                if (row.result !== "no") throw Error("missing no")
            } else {
                unique.add(+id)
                settled += Number(rows[q].result!=="open")+Number(rows[q+1].result!=="open")
            }
        }
        if (file === "calls") {
            if (rows.filter(x => x.result==="no").length !== forward.length) throw Error("missing replay")
            console.log(dir,forward.length,"separations in both orders")
        } else {
            if (unique.size !== forward.length) throw Error("duplicate common call")
            console.log(dir,forward.length,"pairs with a shared call,",settled,"settled directions")
        }
    }
    if (dir === "trial") continue
    for (let i=0; i<rows.length; i+=2) {
        const a = rows[i], b = rows[i+1]
        if (a.name !== b.name || names.has(a.name)) throw Error("bad draw "+a.name)
        names.add(a.name)
        const entry = [dir,a.idx,a.name,answer(a),answer(b)]
        for (const j of [i,i+1]) {
            if (dir === "second" && rows[j].result !== "open" && rows[j].result !== late[j].result)
                throw Error("late rule changed a decision")
            entry.push(dir === "second" && rows[j].result === "open" ? answer(late[j]) : "-")
        }
        ledger.push(entry.join("\t"))
    }
}
await Bun.write(root+"/ledger.tsv",ledger.join("\n")+"\n")
