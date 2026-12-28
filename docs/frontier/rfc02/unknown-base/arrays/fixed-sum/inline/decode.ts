// Split each fixed_sum at the live register interfaces. All four
// wrappers use the same prologue, unsigned range test and fallback.
// Only the JA displacement and order of the two independent loads vary.
import { strict as assert } from "node:assert"
import { join } from "node:path"
import { readFileSync, writeFileSync } from "node:fs"

function read(root:string,cpu:string,w:number) {
    const head="55 4889e5 498b4510 488b4010 488b00 488b4710 488d48f0 4881f9f0030000"
    const mask=cpu==="native"?"488b17 89c1 81e1f0070000":"89c1 81e1f0070000 488b17"
    const rows=readFileSync(join(root,cpu,"short"+w+".txt"),"utf8").trimEnd()
        .split("\n").map(s=>{
            const [pc,hex,op,args]=s.split("\t")
            return {pc:+pc,hex,op,args}
        })
    const part=(start:number,n:number)=>rows.slice(start,start+n).map(x=>x.hex).join(" ")
    assert.equal(part(0,8),head)
    assert.equal(part(9,3),mask)
    assert.equal(rows[12].pc,47)
    assert.equal(rows[8].pc,30)
    assert(/^0f87[0-9a-f]{8}$/.test(rows[8].hex))
    const delta=Buffer.from(rows[8].hex,"hex").readInt32LE(2)
    const call=rows.findIndex(x=>x.hex==="48b8@fixed")
    assert.equal(part(call,4),"48b8@fixed ffd0 5d c3")
    assert.equal(rows[call].pc,36+delta)
    const end=cpu==="native"?(w===32?357:515):(w===32?274:248)
    const j=rows.findIndex(x=>x.pc===end)
    assert.equal(rows[j].args,"rcx, rax")
    assert.equal(rows[j].op,"cmp")
    const tag=w===32?"f32":"f64"
    return {delta,pc:rows[call].pc,tag,mid:rows.slice(12,j),end}
}
function listing(data:ReturnType<typeof read>) {
    const starts=new Set([47])
    let pc=47
    const ops=data.mid.map(row=>{
        assert.equal(pc,row.pc)
        assert(/^(?:[0-9a-f]{2})+$/.test(row.hex))
        pc+=row.hex.length/2
        const branch=/^(?:7[245]..|0f8[25]........)$/.test(row.hex)
        assert.equal(branch,row.op.startsWith("j"))
        if(branch){
            const buf=Buffer.from(row.hex,"hex")
            const dest=pc+(buf.length===2?buf.readInt8(1):buf.readInt32LE(2))
            assert.equal(row.args,"L"+dest)
            starts.add(pc)
            starts.add(dest)
        }
        // RCX is the complete-row cut carried to the tail. RAX and
        // RDX carry the length and array address across this region.
        if(!["cmp","test","nop"].includes(row.op))
            assert(!/^[er][acd]x,/.test(row.args))
        const pair=/^(?:c4e37d19c101|c5f9c6c801)$/.test(row.hex)?"_"+data.tag.slice(1):""
        return {pc:row.pc,next:pc,branch,name:"I.x"+row.hex+pair}
    })
    assert.equal(pc,data.end)
    let first=47
    const rows:string[]=[]
    let body:string[]=[]
    function emit(next:number,term:string){
        assert(starts.delete(first))
        rows.push("("+first+", [ "+body.join(", ")+" ], "+next+", "+term+")")
        first=next
        body=[]
    }
    for(const op of ops){
        if(starts.has(op.pc)&&body.length) emit(op.pc,"go")
        if(op.branch) emit(op.next,op.name)
        else body.push(op.name)
    }
    emit(pc,"I.handoff")
    assert.equal(starts.size,0)
    return "[\n  "+rows.join(",\n  ")+" ]"
}
export function inline(root:string,src:string) {
    const base=`from Prim.Native.Nat use ℕ
from openbase.Kind use Precision, f32, f64
`
    let graph=base+`from openbase.Block use Target, baseline, host
abbrev pub jump : Precision → Target → ℕ × ℕ
`
    let image=base+`from std.List use List, [], ◌∷◌
from openbase.RowFrame use S, Program, Row, line, lookup, go
use openbase.InlineIntel as I

abbrev pub image : Precision → List Row
`
    for(const cpu of ["native","x86-64"]) for(const w of [32,64]){
        const data=read(root,cpu,w)
        graph+="jump "+data.tag+(cpu==="native"?" host":" baseline")+" = ("+data.delta+", "+data.pc+")\n"
        if(cpu==="native") image+="image "+data.tag+" = "+listing(data)+"\n"
    }
    writeFileSync(join(src,"HeadImage.antt"),graph)
    writeFileSync(join(src,"InlineImage.antt"),image+`
abbrev pub after : Precision → ℕ → S → S
after p pc = line (lookup (image p) pc).1
abbrev pub prog : Precision → Program
prog p pc s =
  let row = lookup (image p) pc in
  row.3 row.2 (after p pc s)
`)
}
if(import.meta.main) inline(Bun.argv[2],Bun.argv[3])
