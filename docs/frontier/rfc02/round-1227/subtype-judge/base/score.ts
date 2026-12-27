// Join only after all certificates are written. Do not hide an unknown
// behind the reference answer or drop any question from the denominator.
import { readFileSync } from "node:fs"
const directory = Bun.argv[2]
const read = (file: string) => readFileSync(directory + "/" + file,"utf8").trimEnd().split("\n")
const results = read("certificates.jsonl").map(s => JSON.parse(s))
const oracle = read("answers.tsv")
if (oracle.length !== 240 || results.length !== 240) throw Error("incomplete comparison")
let differences = 0
const counts = new Map<string,number>()
for (const [k,x] of results.entries()) {
    const [i, side, truth] = oracle[k].split("\t")
    if (x.idx !== +i || x.direction !== side || !["true","false"].includes(truth)) throw Error("oracle order")
    const label = x.group + " " + x.result + "/" + truth
    counts.set(label,(counts.get(label) ?? 0)+1)
    if (x.result === "open") console.log("open",i,side,x.name,truth)
    else if ((x.result === "yes") !== (truth === "true")) {
        differences++
        console.log("mismatch",i,side,x.name,x.result,truth,x.expr)
    }
}
for (const [k,n] of counts) console.log(k,n)
console.log("disagreements",differences)
