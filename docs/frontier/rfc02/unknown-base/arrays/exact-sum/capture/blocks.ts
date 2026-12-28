// Get basic blocks from the complete instruction listings. AnTT reads
// instruction meanings by hex bytes and computes all relative branches.
import { strict as assert } from "node:assert"
import { readFileSync } from "node:fs"

export function blocks(path: string, size: number) {
    const starts = new Set([0])
    let end = 0
    const code = readFileSync(path, "utf8").trimEnd().split("\n").map(row => {
        const [offset, hex, op, arg] = row.split("\t")
        const pc = Number(offset)
        assert.equal(pc, end)
        assert(/^(?:[a-f0-9]{2})+$/.test(hex))
        end += hex.length / 2
        const short = /^(?:74|75|7c|7d|eb)..$/.test(hex)
        const near = /^(?:0f(?:8c|84|85)|e9)........$/.test(hex)
        assert.equal(short || near, op.startsWith("j"))
        if (short || near) {
            const bytes = Buffer.from(hex, "hex")
            const dest = end + (short ? bytes.readInt8(1) : bytes.readInt32LE(bytes.length - 4))
            assert.equal(arg, "L" + dest)
            starts.add(dest)
        }
        const term = short || near || hex === "c3"
        if (term && end < size) starts.add(end)
        return {pc, end, term, name: "I.x" + hex}
    })
    assert.equal(end, size)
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
        if (starts.has(op.pc) && body.length) emit(op.pc, "go")
        if (op.term) emit(op.end, op.name)
        else body.push(op.name)
    }
    if (body.length) emit(end, "(λ k s. stuck)")
    assert.equal(starts.size, 0)
    return rows.join(",\n  ")
}
