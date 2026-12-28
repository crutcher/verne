// Slab and fallback calls return symbolic results. Split the program
// at the scalar join to check its continuation on any returned word.
import { strict as assert } from "node:assert"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

function blocks(path: string) {
    const starts = new Set([0])
    let end = 0
    const code = readFileSync(path,"utf8").trimEnd().split("\n").map(row => {
        const [offset, hex, op, arg] = row.split("\t")
        const pc = Number(offset)
        assert.equal(pc, end)
        assert(/^(?:[a-f0-9]{2})+$|^(?:49be@slab|48b8@(?:sum8|nan))$/.test(hex))
        end += hex.includes("@") ? 10 : hex.length / 2
        const short = /^(?:72|75|eb)..$/.test(hex)
        assert.equal(short, op.startsWith("j"))
        if (short) {
            const bytes = Buffer.from(hex, "hex")
            const dest = end + bytes.readInt8(1)
            assert.equal(arg, "L" + dest)
            starts.add(dest)
        }
        const term = short || hex === "c5fb5845e8" || hex === "c3"
        if (term) starts.add(end)
        return {pc, end, term, name: "I.x" + hex.replace("@","_")}
    })
    assert.equal(end, 144)
    assert.equal(code.at(-1)?.term, false)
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
        if (starts.has(op.pc) && body.length) emit(op.pc, "I.go")
        if (op.term) emit(op.end, op.name)
        else body.push(op.name)
    }
    // Padding after the last RET also has a row, with no successor.
    emit(end, "(λ k s. I.stuck)")
    assert.equal(starts.size, 0)
    return rows.join(",\n  ")
}

export function packedImage(root: string, output: string) {
    const host = blocks(join(root, "native", "packed16.txt"))
    writeFileSync(output, `from std.List use List, [], ◌∷◌
use openbase.PackedIntel as I

abbrev pub image : List I.Row
image = [
  ${host} ]
`)
}

if (import.meta.main) packedImage(Bun.argv[2], Bun.argv[3])
