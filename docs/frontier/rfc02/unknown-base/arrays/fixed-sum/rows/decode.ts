// Split only at actual transfers and their targets. Decoder output
// names byte strings, never assembler operands or proof lemmas.
import { strict as assert } from "node:assert"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

function listing(root:string,cpu:string,w:number) {
    const text = readFileSync(join(root,cpu,"rows"+w+".txt"),"utf8")
    let pc=0
    const starts=new Set([0])
    const ops=text.trimEnd().split("\n").map(row=>{
        const [off,hex,op,args]=row.split("\t")
        assert.equal(pc,+off)
        assert(/^(?:[0-9a-f]{2})+$/.test(hex))
        pc+=hex.length/2
        const branch=/^(?:7[45c]..|0f8[45c]........)$/.test(hex)
        assert.equal(branch,op.startsWith("j"))
        if(branch) {
            const buf=Buffer.from(hex,"hex")
            const k=pc+(buf.length===2 ? buf.readInt8(1) : buf.readInt32LE(2))
            assert.equal(args,"L"+k)
            starts.add(k)
        }
        const term=branch||hex==="c3"
        if(term) starts.add(pc)
        const size=/^(?:660f15c.|c4e37d19c101|c5f9c6c801)$/.test(hex)?"_"+w:""
        return {off:+off,pc,term,name:"I.x"+hex+size}
    })
    const rows:string[]=[]
    let start=0
    let body:string[]=[]
    function emit(end:number,term:string){
        assert(starts.delete(start))
        rows.push("("+start+", [ "+body.join(", ")+" ], "+end+", "+term+")")
        body=[]
        start=end
    }
    for(const op of ops){
        if(starts.has(op.off)&&body.length) emit(op.off,"go")
        if(op.term) emit(op.pc,op.name)
        else body.push(op.name)
    }
    emit(pc,"(λ k s. stuck)")
    assert.equal(starts.size,0)
    return "[\n  "+rows.join(",\n  ")+" ]"
}

export function rows(root:string,src:string){
    writeFileSync(join(src,"RowImage.antt"),`from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from openbase.Kind use Precision, f32, f64
from openbase.Block use Target, baseline, host
from openbase.RowFrame use S, Program, Row, line, lookup, go, stuck
use openbase.RowIntel as I

abbrev pub image : Precision → Target → List Row
image f32 baseline = ${listing(root,"x86-64",32)}
image f64 baseline = ${listing(root,"x86-64",64)}
image f32 host = ${listing(root,"native",32)}
image f64 host = ${listing(root,"native",64)}

abbrev pub after : Precision → Target → ℕ → S → S
after p c pc = line (lookup (image p c) pc).1

abbrev pub prog : Precision → Target → Program
prog p c pc s =
  let row = lookup (image p c) pc in
  row.3 row.2 (after p c pc s)
`)
}
if (import.meta.main) rows(Bun.argv[2],Bun.argv[3])
