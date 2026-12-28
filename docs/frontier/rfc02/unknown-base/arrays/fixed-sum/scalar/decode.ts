// Partition the installed bytes at transfers and their targets. Only
// the two installer-verified MOVABS relocations have symbolic bytes.
// AnTT computes branch displacements again from the successor PCs.
import { strict as assert } from "node:assert"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

function listing(root: string, cpu: string, front: boolean, single: boolean) {
    const name = (front ? "fixed" : "chain") + (single ? "32" : "64") + ".txt"
    const size = front ? (single ? 96 : 112) : (cpu === "native" ? 160 : 144)
    const ns = front && single ? "F" : "I"
    const starts = new Set([0])
    let end = 0
    const text = readFileSync(join(root,cpu,name),"utf8")
    const code = text.trimEnd().split("\n").map(row => {
        const [offset, raw, op, arg] = row.split("\t")
        // Entry.call has a single abstract callee slot. The native target
        // binds it to both, baseline to node. General.Results supplies that binding.
        if (front && raw.includes("@") && raw!=="48b8@nan")
            assert.equal(raw,cpu==="native"?"48b8@both":"48b8@node")
        const hex = front ? raw.replace("@both","@node") : raw
        const pc = Number(offset)
        assert.equal(pc,end)
        assert(/^(?:[a-f0-9]{2})+$/.test(hex) || front && /^48b8@(?:node|nan)$/.test(hex))
        end += hex.includes("@") ? 10 : hex.length / 2
        const branch = /^(?:72|74|75|7d)..$/.test(hex)
        assert.equal(branch,op.startsWith("j"))
        if (branch) {
            const dest = end + Buffer.from(hex,"hex").readInt8(1)
            assert.equal(arg,"L" + dest)
            starts.add(dest)
        }
        const term = branch || hex === "c3" || (front && hex === "ffd0")
        if (term) starts.add(end)
        // Only integer instructions in SerialIntel are shared by both
        // element widths. All its scalar-double instructions use F2 or C5 FB.
        let use = ns
        if (!front && single) {
            assert(!/^(?:f2|c5fb)/.test(hex))
            if (/^(?:f3|c5fa)/.test(hex)) use = "N"
        }
        return {pc, end, term, instruction: use + ".x" + hex.replace("@","_")}
    })
    assert.equal(end,size)
    assert.equal(code.at(-1)?.term,false)
    const rows: string[] = []
    let first = 0
    let body: string[] = []
    function emit(next: number, branch: string) {
        assert(starts.delete(first))
        const ops = body.length ? "[ " + body.join(", ") + " ]" : "[]"
        rows.push(`(${first}, ${ops}, ${next}, ${branch})`)
        body = []
        first = next
    }
    for (const op of code) {
        if (starts.has(op.pc) && body.length) emit(op.pc, ns + ".go")
        if (op.term) emit(op.end,op.instruction)
        else body.push(op.instruction)
    }
    emit(end,"(λ k s. " + ns + ".stuck)")
    assert.equal(starts.size,0)
    return "[\n  " + rows.join(",\n  ") + " ]"
}

export function scalar(root: string, src: string) {
    const common = `from std.List use List, [], ◌∷◌
from openbase.Block use Target, baseline, host
`
    writeFileSync(join(src,"ChainImage.antt"),common + `from openbase.Kind use Precision, f32, f64
use openbase.SerialIntel as I
use openbase.Chain32 as N

abbrev pub image : Precision → Target → List I.Row
image f32 baseline = ${listing(root,"x86-64",false,true)}
image f32 host = ${listing(root,"native",false,true)}
image f64 baseline = ${listing(root,"x86-64",false,false)}
image f64 host = ${listing(root,"native",false,false)}
`)
    writeFileSync(join(src,"FrontImage.antt"),common + `use openbase.EntryIntel as I
use openbase.FrontIntel as F

abbrev pub small : Target → List F.Row
small baseline = ${listing(root,"x86-64",true,true)}
small host = ${listing(root,"native",true,true)}

abbrev pub large : Target → List I.Row
large baseline = ${listing(root,"x86-64",true,false)}
large host = ${listing(root,"native",true,false)}
`)
}
if (import.meta.main) scalar(Bun.argv[2],Bun.argv[3])
