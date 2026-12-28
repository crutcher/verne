// The five calls have exact installed destinations checked by live.jl.
// Inside the model they become applications to the actual argument slots.
import { strict as assert } from "node:assert"
import { readFileSync,writeFileSync } from "node:fs"
import { join } from "node:path"

function listing(root:string,w:number) {
    const text=readFileSync(join(root,"native","both"+w+".txt"),"utf8")
    let pc=0
    const starts=new Set([0])
    const ops=text.trimEnd().split("\n").map(row=>{
        const [off,hex,op,arg]=row.split("\t")
        assert.equal(+off,pc)
        assert(/^(?:[a-f0-9]{2})+$|^(?:48b8|49b9)@(?:node|both|united|leftadd)$/.test(hex))
        pc+=hex.includes("@")?10:hex.length/2
        const branch=/^(?:eb..|0f8[3e]........)$/.test(hex)
        assert.equal(branch,op.startsWith("j"))
        if(branch) {
            const b=Buffer.from(hex,"hex")
            const target=pc+(b.length===2?b.readInt8(1):b.readInt32LE(2))
            assert.equal(arg,"L"+target)
            starts.add(target)
        }
        const term=branch||hex==="c3"
        if(term) starts.add(pc)
        if(op.startsWith("v")) assert(hex.startsWith(w===32?"c5fa":"c5fb"))
        assert(!/^41ffd1$/.test(hex)||w===64)
        return {pc:+off,end:pc,term,name:"D.x"+hex.replace("@","_")}
    })
    assert.equal(pc,288)
    const rows:string[]=[]
    let start=0
    let body:string[]=[]
    function emit(next:number,term:string) {
        assert(starts.delete(start))
        rows.push("("+start+", [ "+body.join(", ")+" ], "+next+", "+term+")")
        start=next
        body=[]
    }
    for(const op of ops){
        if(starts.has(op.pc)&&body.length) emit(op.pc,"D.go")
        if(op.term) emit(op.end,op.name)
        else body.push(op.name)
    }
    emit(pc,"(λ k s. D.stop (D.single, D.missing))")
    assert.equal(starts.size,0)
    return "[\n  "+rows.join(",\n  ")+" ]"
}

export function dual(root:string,src:string) {
    writeFileSync(join(src,"DualImage.antt"),`from std.List use List, [], ◌∷◌
from openbase.Kind use Precision, f32, f64
use openbase.DualIntel as D

abbrev pub image : Precision → List D.Row
image f32 = ${listing(root,32)}
image f64 = ${listing(root,64)}
`)
}
if(import.meta.main) dual(Bun.argv[2],Bun.argv[3])
