// CALL is an operation on symbolic results here. Each target address
// is verified when the installed instruction listing is made.
import { strict as assert } from "node:assert"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

function rows(root: string, cpu: string, single: boolean) {
    const file = join(root,cpu,single ? "node32.txt" : "node64.txt")
    const starts = new Set([0])
    let end = 0
    const code = readFileSync(file,"utf8").trimEnd().split("\n").map(row => {
        const [offset, bytes, op, arg] = row.split("\t")
        const pc = Number(offset)
        assert.equal(pc,end)
        assert(/^(?:[0-9a-f]{2})+$|^(?:49bc@node|48b8@chain|48b8@rows)$/.test(bytes))
        // A frame contains exactly one floating spill slot. Its offset
        // and width must agree with the arithmetic of this entry point.
        if (/^(?:f[23]|c5)/.test(bytes)) {
            assert(single ? /^(?:f30f|c5fa|c5f2)/.test(bytes) : /^(?:f20f|c5fb|c5f3)/.test(bytes))
        }
        end += bytes.includes("@") ? 10 : bytes.length/2
        const branch = /^(?:7e|76|74|eb)..$/.test(bytes)
        assert.equal(branch,op.startsWith("j"))
        if (branch) {
            const destination = end + Buffer.from(bytes,"hex").readInt8(1)
            assert.equal(arg,"L" + destination)
            starts.add(destination)
        }
        const terminal = branch || bytes === "c3"
        if (terminal) starts.add(end)
        return {pc,end,terminal,name:"I.x" + bytes.replace("@","_")}
    })
    assert.equal(end,224)
    const result: string[] = []
    let first = 0
    let ops: string[] = []
    function emit(next: number, branch: string) {
        assert(starts.delete(first))
        const body = ops.length ? "[ " + ops.join(", ") + " ]" : "[]"
        result.push("(" + first + ", " + body + ", " + next + ", " + branch + ")")
        ops = []
        first = next
    }
    for (const ins of code) {
        if (starts.has(ins.pc) && ops.length) emit(ins.pc,"I.fall")
        if (ins.terminal) emit(ins.end,ins.name)
        else ops.push(ins.name)
    }
    assert.equal(first,213)
    emit(end,"I.stop")
    assert.equal(starts.size,0)
    return "[\n  " + result.join(",\n  ") + " ]"
}

export function route(root: string, src: string) {
    writeFileSync(join(src,"RouteImage.antt"),`from std.List use List, [], ◌∷◌
from openbase.Block use Target, baseline, host
from openbase.Kind use Precision, f32, f64
use openbase.RouteIntel as I

abbrev pub image : Precision → Target → List I.Row
image f32 baseline = ${rows(root,"x86-64",true)}
image f32 host = ${rows(root,"native",true)}
image f64 baseline = ${rows(root,"x86-64",false)}
image f64 host = ${rows(root,"native",false)}
`)
}

if (import.meta.main) route(Bun.argv[2],Bun.argv[3])
