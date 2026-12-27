// Try the old quotation phase directly, before any narrowing. Give its
// dependency walker the new root rather than the Julia research roots.
import { antt, stage, write } from "./stage"

const dir = stage()
console.log(dir)
write(dir+"/src/Lib.antt",`from Prim.Native.Nat use ℕ
from std.List use List
from std.Option use Option
from Rattle.ir.specs use CodeInfo
from Rattle.eval.specs.EvalIr use State, Moved, move

abbrev root : ℕ → CodeInfo → Option (List CodeInfo) → State → Moved
root = move
`)
const text = antt(dir,"print","--standalone","src/Lib.antt")
write(dir+"/work/roots",text+"\n")
console.log("Standalone lines",text.split("\n").length)
process.chdir(dir)
const {reach,raw} = await import("../one-evaluator/gen/core")
const {compile} = await import("../one-evaluator/gen/quote")
const root = '"Rattle.eval.specs.EvalIr.move"'
if (!raw.has(root)) throw Error("No move body")
const names = [...reach([root])]
console.log("Reached",names.length,"definitions")
let count = 0
for (const k of names) {
    try {
        compile(k)
        count++
    } catch (e) {
        console.log("First refusal after",count,"at",k,String(e).slice(0,500))
        break
    }
}
