// Byte decoder for the inlined baseline vector region. Reuse the instruction
// semantics of the out-of-line loop under a register projection. The first
// loads use ax=si=0, the block base. For Float64, RDI then occupies ax and
// RSI occupies dx. For Float32, R9/R8/RSI/RDI occupy r8/di/cx/dx. XMM
// numbers are unchanged. RAX=n, RCX=16*floor(n/16), RDX=base stay live.
import { strict as assert } from "node:assert"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

// Substitutions change only register names or a zero base/index.
// Both forms count every memory lane with RowIntel.bump.
const project64: Record<string,string> = {
    "660f100a":"660f100cf0", "660f104210":"660f1044f010",
    "660f105220":"660f1054f020", "660f106230":"660f1064f030",
    "660f105a40":"660f105cf040", "660f106a50":"660f106cf050",
    "660f107260":"660f1074f060", "660f107a70":"660f107cf070",
    "66440f104790":"66440f104090", "66440f1047a0":"66440f1040a0",
    "66440f1047b0":"66440f1040b0", "66440f1047c0":"66440f1040c0",
    "66440f1047d0":"66440f1040d0", "66440f1047e0":"66440f1040e0",
    "66440f1047f0":"66440f1040f0", "66440f1007":"66440f1000",
    "4883ef80":"4883e880", "48ffce":"48ffca", "660f15c1":"660f15c1_64",
}
const project32: Record<string,string> = {
    "0f1002":"0f1004b0", "0f104a10":"0f104cb010",
    "0f105220":"0f1054b020", "0f105a30":"0f105cb030",
    "be01000000":"b901000000", "4883ff02":"4883fa02",
    "48ffcf":"48ffca", "4989f8":"4889d7", "4983e0fe":"4883e7fe",
    "31f6":"31c9",
    "410f106190":"410f106090", "410f1041a0":"410f1040a0",
    "410f1041b0":"410f1040b0", "410f1041c0":"410f1040c0",
    "410f1041d0":"410f1040d0", "410f1049e0":"410f1048e0",
    "410f1051f0":"410f1050f0", "410f1019":"410f1018",
    "4883c602":"4883c102", "4983e980":"4983e880", "4939f0":"4839cf",
    "40f6c701":"f6c201", "48ffc6":"48ffc1", "48c1e606":"48c1e106",
    "0f102432":"0f102408", "0f10643210":"0f10640810",
    "0f10643220":"0f10640820", "0f10643230":"0f10640830",
    "660f15c8":"660f15c8_32",
}
const special64: Record<string,string> = {
    "4883f820":"(compare n)", "4889c6":"(copy n)",
    "48c1ee04":"shift", "488dbaf0000000":"pointer64",
}
const special32: Record<string,string> = {
    "4883f820":"(compare n)", "4889c7":"(copy n)",
    "48c1ef04":"shift", "4c8d8ab0000000":"pointer32",
}
const identical64 = new Set((
    "0f1f00 66410f58c8 66410f58c0 66410f58d0 66410f58e0 66410f58d8 66410f58e8 "+
    "66410f58f0 66410f58f8 660f58e7 660f58d6 660f58c5 660f58c4 660f58cb 660f58ca "+
    "660f58c8 660f28c1 f20f58c1").split(" "))
const identical32 = new Set((
    "0f1f00 0f28e8 0f58ec 0f28e1 0f58e0 0f28f2 0f58f0 0f28fb "+
    "0f58f8 0f58c5 0f58cc 0f58d6 0f58df 0f58c4 0f58d4 0f58dc 0f58cb 0f58c2 0f58c1 "+
    "0f28c8 0f58c8 0f28c1 0fc6c155 f30f58c1").split(" "))

function region(root:string, width:32|64) {
    const project=width===32 ? project32 : project64
    const special=width===32 ? special32 : special64
    const identical=width===32 ? identical32 : identical64
    const stop=width===32 ? 274 : 248
    const text=readFileSync(join(root,"x86-64","short"+width+".txt"),"utf8")
    const lines=text.trimEnd().split("\n").map(line=>line.split("\t"))
    assert(lines.some(([pc,hex])=>+pc===stop && hex==="4839c1"))
    const body=lines.filter(([pc])=>47<=+pc && +pc<stop)
    const starts=new Set([47])
    let end=47
    const code=body.map(([offset,hex,op,args])=>{
        assert.equal(+offset,end)
        assert(/^(?:[0-9a-f]{2})+$/.test(hex))
        end+=hex.length/2
        const writes=!(op.startsWith("j") || ["test","cmp","nop"].includes(op))
        if(writes) assert(!/^(?:[re]?[acd]x|[acd][hl])(?:,|$)/.test(args))
        const jump=/^(?:7[245]..|0f82........)$/.test(hex)
        assert.equal(op.startsWith("j"),jump)
        if(jump) {
            const buf=Buffer.from(hex,"hex")
            const target=end+(buf.length===2 ? buf.readInt8(1) : buf.readInt32LE(2))
            assert.equal(args,"L"+target)
            // No jump may reenter the first loads with a sliding pointer.
            assert(target >= (width===32 ? 72 : 92) && target < stop)
            const branch=hex.startsWith("75") ? "nonzero" : hex.startsWith("74") ? "equal" : "below"
            starts.add(target)
            starts.add(end)
            return {pc:+offset,end,jump,name:"("+branch+" "+target+")"}
        }
        if(width===64) {
            assert.equal(hex.startsWith("660f10"),+offset<86)
            assert.equal(hex==="488dbaf0000000",+offset===102)
        }
        const name=special[hex] ?? "I.x"+(project[hex] ?? hex)
        assert(identical.has(hex) || hex in project || hex in special,hex)
        return {pc:+offset,end,jump,name}
    })
    assert.equal(end,stop)
    const rows:string[]=[]
    let start=47
    let ops:string[]=[]
    function emit(pc:number,term:string) {
        assert(starts.delete(start))
        rows.push("("+start+", [ "+ops.join(", ")+" ], "+pc+", "+term+")")
        start=pc
        ops=[]
    }
    for(const inst of code) {
        if(starts.has(inst.pc)&&ops.length) emit(inst.pc,"go")
        if(inst.jump) emit(inst.end,inst.name)
        else ops.push(inst.name)
    }
    emit(stop,"handoff")
    assert.equal(starts.size,0)
    return "[\n  "+rows.join(",\n  ")+" ]"
}

export function fastsse(root:string,src:string) {
    writeFileSync(join(src,"FastSSEImage.antt"),`from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from openbase.Kind use Precision, f32, f64
from openbase.RowFrame use S, Program, Row, lookup, line, go
from openbase.FastSSEIntel use compare, copy, shift, pointer64, pointer32, below, equal, nonzero, handoff
use openbase.RowIntel as I

abbrev pub image : Precision → ℕ → List Row
image f32 n = ${region(root,32)}
image f64 n = ${region(root,64)}

abbrev pub after : Precision → ℕ → ℕ → S → S
after p n pc = line (lookup (image p n) pc).1

abbrev pub prog : Precision → ℕ → Program
prog p n pc s =
  let row = lookup (image p n) pc in
  row.3 row.2 (after p n pc s)
`)
}
if (import.meta.main) fastsse(Bun.argv[2],Bun.argv[3])
