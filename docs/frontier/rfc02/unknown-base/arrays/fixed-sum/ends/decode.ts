// Split at each transfer and branch destination. Bytes, not the text
// operands, name the operations interpreted in EndIntel.
import { strict as assert } from "node:assert"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

function listing(root: string, single: boolean) {
    const starts = new Set([0])
    let end = 0
    const file = join(root,"native",single ? "leftadd32.txt" : "leftadd64.txt")
    const code = readFileSync(file,"utf8").trimEnd().split("\n").map(row => {
        const [offset,hex,op,arg] = row.split("\t")
        const pc = Number(offset)
        assert.equal(pc,end)
        assert(/^(?:[a-f0-9]{2})+$/.test(hex))
        if (/^c[45]/.test(hex))
            assert(single ? /^(?:c4a17[2a]|c5fa)/.test(hex) : /^(?:c4a17[3b]|c5fb)/.test(hex))
        end += hex.length / 2
        const branch = /^(?:(?:74|75|eb)..|0f84........)$/.test(hex)
        assert.equal(branch,op.startsWith("j"))
        if (branch) {
            const b = Buffer.from(hex,"hex")
            const target = end + (b.length === 2 ? b.readInt8(1) : b.readInt32LE(2))
            assert.equal(arg,"L" + target)
            starts.add(target)
        }
        const term = branch || hex === "c3"
        if (term) starts.add(end)
        return {pc,end,term,name:"I.x"+hex}
    })
    assert.equal(end,224)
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
        if (starts.has(op.pc) && body.length) emit(op.pc,"I.fall")
        if (op.term) emit(op.end,op.name)
        else body.push(op.name)
    }
    assert.equal(first,220)
    emit(end,"I.stop")
    assert.equal(starts.size,0)
    return "[\n  " + rows.join(",\n  ") + " ]"
}

export function ends(root: string, src: string) {
    writeFileSync(join(src,"EndImage.antt"),`from std.List use List, [], ◌∷◌
from openbase.Kind use Precision, f32, f64
use openbase.EndIntel as I

abbrev pub image : Precision → List I.Row
image f32 = ${listing(root,true)}
image f64 = ${listing(root,false)}
`)
}

if (import.meta.main) ends(Bun.argv[2],Bun.argv[3])
