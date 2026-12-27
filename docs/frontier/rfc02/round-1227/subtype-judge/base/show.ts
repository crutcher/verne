import { readFileSync } from "node:fs"
const [dir,n,side] = Bun.argv.slice(2)
const path = (Bun.env.EVAL_WORK ?? "/tmp")+"/basefit/"+dir
const i = (Number(n)-1)*2 + Number(side === "ba")
const line = (file: string) => readFileSync(path+"/"+file,"utf8").split("\n")[i]
const x = JSON.parse(line("certificates.jsonl"))
if (x.idx !== +n || x.direction !== side) throw Error("Use first, second or trial, row 1..120, ab or ba")
console.log(x.group, x.name, n, side, x.result)
console.log("A", JSON.stringify(x.a))
console.log("B", JSON.stringify(x.b))
if (x.result === "yes") console.log(x.cover.join("\n"))
if (x.result === "no") {
    console.log("arguments",x.expr)
    console.log("key",JSON.stringify(x.key))
    console.log("Left admits\n"+x.accept.join("\n"))
    console.log("Right excludes\n"+x.exclude.join("\n"))
}
if (x.result === "open") console.log(x.tried,"proposals, unresolved obligation",x.issue)
console.log("Julia",line("answers.tsv").split("\t")[2])
