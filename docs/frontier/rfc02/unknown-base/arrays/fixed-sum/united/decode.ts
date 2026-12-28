// Decode complete native callees. Every non-branch instruction is
// named by its bytes. Only RET needs to know the result convention.
import {strict as assert} from "node:assert"
import {readFileSync, writeFileSync} from "node:fs"
import {join} from "node:path"

function listing(root:string,w:number) {
    const text=readFileSync(join(root,"native","united"+w+".txt"),"utf8")
    let pc=0
    const starts=new Set([0])
    const code=text.trimEnd().split("\n").map(row=>{
        const [off,hex,op,args]=row.split("\t")
        assert.equal(pc,+off)
        assert(/^(?:[0-9a-f]{2})+$/.test(hex))
        pc+=hex.length/2
        const branch=/^7[cd]..$/.test(hex)
        assert.equal(branch,op.startsWith("j"))
        let name="I.x"+hex
        if(branch) {
            const k=pc+Buffer.from(hex,"hex").readInt8(1)
            assert.equal(args,"L"+k)
            starts.add(k)
            name="(I."+(hex.startsWith("7c") ? "less" : "ge")+" "+k+")"
        }
        if(hex==="c3") name="I.ret"+w
        const term=branch||hex==="c3"
        if(term) starts.add(pc)
        return {off:+off,pc,term,name}
    })
    let start=0
    const rows:string[]=[]
    let body:string[]=[]
    function emit(end:number,term:string) {
        assert(starts.delete(start))
        rows.push("("+start+", [ "+body.join(", ")+" ], "+end+", "+term+")")
        start=end
        body=[]
    }
    for(const op of code){
        if(starts.has(op.off)&&body.length) emit(op.off,"go")
        if(op.term) emit(op.pc,op.name)
        else body.push(op.name)
    }
    emit(pc,"(λ k s. stuck)")
    assert.equal(starts.size,0)
    return "[\n  "+rows.join(",\n  ")+" ]"
}

export function united(root:string,src:string){
    writeFileSync(join(src,"UnitedImage.antt"),`from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from openbase.Kind use Precision, f32, f64
from openbase.UnitedFrame use S, Program, Row, line, lookup, go, stuck
use openbase.UnitedIntel as I

abbrev pub image : Precision → List Row
image f32 = ${listing(root,32)}
image f64 = ${listing(root,64)}

abbrev pub after : Precision → ℕ → S → S
after p pc = line (lookup (image p) pc).1

abbrev pub prog : Precision → Program
prog p pc s =
  let row = lookup (image p) pc in
  row.3 row.2 (after p pc s)
`)
}
if(import.meta.main) united(Bun.argv[2],Bun.argv[3])
