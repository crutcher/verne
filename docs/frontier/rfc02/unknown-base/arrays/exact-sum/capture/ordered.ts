// Partition each live listing at control transfers and branch targets.
// Names retain exact bytes, including displacements. The AnTT
// definitions compute branch destinations again from the next PC.
import { strict as assert } from "node:assert"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

function blocks(path: string, size: number) {
    const starts = new Set([0])
    let end = 0
    const code = readFileSync(path,"utf8").trimEnd().split("\n").map(row => {
        const [offset, hex, op, arg] = row.split("\t")
        const pc = Number(offset)
        assert.equal(pc, end)
        assert(/^(?:[a-f0-9]{2})+$/.test(hex))
        end += hex.length / 2
        const short = /^(?:72|74|75|7d)..$/.test(hex)
        assert.equal(short, op.startsWith("j"))
        if (short) {
            const bytes = Buffer.from(hex, "hex")
            const dest = end + bytes.readInt8(1)
            assert.equal(arg, "L" + dest)
            starts.add(dest)
        }
        const term = short || hex === "c3"
        if (term) starts.add(end)
        return {pc, end, term, name: "I.x" + hex}
    })
    assert.equal(end, size)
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
        if (starts.has(op.pc) && body.length) emit(op.pc, "go")
        if (op.term) emit(op.end, op.name)
        else body.push(op.name)
    }
    // Padding after the last RET also has a row, with no successor.
    emit(end, "(λ k s. stuck)")
    assert.equal(starts.size, 0)
    return rows.join(",\n  ")
}

export function scalarImage(root: string, output: string) {
    const baseline = blocks(join(root, "x86-64", "ordered.txt"), 144)
    const host = blocks(join(root, "native", "ordered.txt"), 160)
    writeFileSync(output, `from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from openbase.Block use Target, baseline, host
from openbase.SerialIntel use S, Program, Row, lookup, line, go, stuck
use openbase.SerialIntel as I

abbrev pub image : Target → List Row
image baseline = [
  ${baseline} ]
image host = [
  ${host} ]

abbrev pub after : Target → ℕ → S → S
after c pc = line (lookup (image c) pc).1

abbrev pub prog : Target → Program
prog c pc s =
  let row = lookup (image c) pc in
  row.3 row.2 (after c pc s)
`)
}

if (import.meta.main) scalarImage(Bun.argv[2], Bun.argv[3])
