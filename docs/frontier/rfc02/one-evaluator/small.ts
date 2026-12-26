// Print the code projection of terms.Runs.check. Remove parentheses and
// read by arity. Sharing identical instructions leaves the tree unchanged.
import {resolve} from "node:path"
import {natives} from "./graph"
const folder = import.meta.dir
const path = resolve(folder,"../../../../bazel-bin/docs/frontier/rfc02/one-evaluator/demo/demo")
const p = Bun.spawnSync(["bun",folder+"/print.ts"],{stderr:"inherit"})
if (!p.success) throw Error("Could not obtain the checked program")
const tokens = p.stdout.toString().replace(/[()]/g, " ").trim().split(/\s+/)
const tags = "lit ident left right seq fork lam call split fix prim attempt access applied closed memo".split(" ")
const ops = "addN subN mulN divN modN powN maxN minN xorN andN orN logN cmpN".split(" ")
const rows:number[][] = [], seen = new Map<string,number>()
let i = 0
function instruction():number {
  const tag = tags.indexOf(tokens[i++].split(".").at(-1)!)
  if (tag < 0) throw Error("Unknown instruction " + tokens[i-1])
  const row = [tag]
  if (tag === 0 || tag === 12) {
    const n = Number(tokens[i++])
    if (!Number.isSafeInteger(n) || n < 0) throw Error("Unsupported natural")
    row.push(n)
  }
  if (tag === 11) {
    const op = natives.indexOf(tokens[i++].split(".").at(-1)!)
    if (op < 0) throw Error("Unknown native " + tokens[i-1])
    row.push(op)
  }
  if (tag === 10) {
    const op = ops.indexOf(tokens[i++].split(".").at(-1)!)
    if (op < 0) throw Error("Unknown natural operation")
    row.push(op)
  }
  for (let k = [0,0,0,0,2,2,1,0,2,1,0,1,0,2,1,1][tag]; k > 0; k--) row.push(instruction())
  const key = row.join(" ")
  if (!seen.has(key)) seen.set(key,rows.push(row)-1)
  return seen.get(key)!
}
const root = instruction()
if (i !== tokens.length) throw Error("Trailing tokens")
const [a,b,c,d] = rows[root].slice(1).flatMap(k=>rows[k].slice(1))
const ids = [root,a,b,c,d,root]
const input = [rows.length,...rows.flat(),1,0,0,ids.length,
  ...ids.flatMap((id,j)=>[j === 0 ? 10 : 50000,id,0])].join(" ")+"\n"
const result = Bun.spawnSync([path],{stdin:Buffer.from(input),stderr:"inherit"})
const answers = result.stdout.toString().trim().split("\n")
const expected = ["none","(1 8)","(1 33)","(1 (((0 1) 11) (1 (((0 3) 44) (0 0)))))","9406415178646722915"]
expected.push("(("+expected[1]+" "+expected[2]+") ("+expected[3]+" "+expected[4]+"))")
if (!result.success || JSON.stringify(answers)!==JSON.stringify(expected)) throw Error("Unexpected results "+answers)
console.log(rows.length+" shared instructions")
for (const [j,label] of ["short","nth","get","put","hash","all"].entries()) console.log(label,answers[j])
