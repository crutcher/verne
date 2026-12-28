// Partition the captured instruction bytes into rows. Target PCs are
// checked against the signed displacements here and recomputed by AnTT.
// Calls are ordinary operations that build symbolic call results.
import { strict as assert } from "node:assert"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

function rows(file: string) {
    const starts = new Set([0])
    let end = 0
    const code = readFileSync(file, "utf8").trimEnd().split("\n").map(row => {
        const [offset, bytes, op, arg] = row.split("\t")
        const pc = Number(offset)
        assert.equal(pc, end)
        assert(/^(?:[0-9a-f]{2})+$|^(?:49bc@node|48b8@ordered|48b9@lanes[48])$/.test(bytes))
        end += bytes.includes("@") ? 10 : bytes.length/2
        const short = /^(?:7e|73|eb)..$/.test(bytes)
        const near = /^(?:e9|0f83)........$/.test(bytes)
        assert.equal(short || near, op.startsWith("j"))
        if (short || near) {
            const b = Buffer.from(bytes,"hex")
            const destination = end + (short ? b.readInt8(1) : b.readInt32LE(b.length-4))
            assert.equal(arg,"L"+destination)
            starts.add(destination)
        }
        const terminal = short || near || bytes === "c3"
        if (terminal) starts.add(end)
        return {pc,end,terminal,name:"I.x"+bytes.replace("@","_")}
    })
    assert.equal(end,384)
    const result: string[] = []
    let first = 0
    let ops: string[] = []
    function emit(next: number, branch: string) {
        assert(starts.delete(first))
        const body = ops.length ? "[ "+ops.join(", ")+" ]" : "[]"
        result.push("("+first+", "+body+", "+next+", "+branch+")")
        ops = []
        first = next
    }
    for (const ins of code) {
        if (starts.has(ins.pc) && ops.length) emit(ins.pc,"I.fall")
        if (ins.terminal) emit(ins.end,ins.name)
        else ops.push(ins.name)
    }
    // Retain unreachable alignment bytes as well.
    assert.equal(first,372)
    emit(end,"I.stop")
    assert.equal(starts.size,0)
    return result.join(",\n  ")
}

export function nodeImage(root: string, output: string) {
    const baseline = rows(join(root,"x86-64","node.txt"))
    const native = rows(join(root,"native","node.txt"))
    writeFileSync(output,[
        "from std.List use List, [], ◌∷◌",
        "from openbase.Block use Target, baseline, host",
        "use openbase.NodeIntel as I",
        "",
        "abbrev pub image : Target → List I.Row",
        "image baseline = [",
        "  "+baseline+" ]",
        "image host = [",
        "  "+native+" ]",
        "",
    ].join("\n"))
}

if (import.meta.main) nodeImage(Bun.argv[2],Bun.argv[3])
