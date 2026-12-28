// Write ScanImage.antt from the listings of bounded. It is data only: rows that end at a jump or before the target of one. The names of
// the instructions are their bytes, and meaning/ScanIntel.antt computes the targets again.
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
        assert(/^(?:[a-f0-9]{2})+$|^(?:48be|48bf|49b8)@(?:abs|bias)$/.test(hex))
        end += hex.includes("@") ? 10 : hex.length / 2
        const short = /^(?:73|74|75|7e)..$/.test(hex)
        const near = /^(?:e9|0f84)........$/.test(hex)
        assert.equal(short || near, op.startsWith("j"))
        if (short || near) {
            const bytes = Buffer.from(hex, "hex")
            const dest = end + (short ? bytes.readInt8(1) : bytes.readInt32LE(bytes.length - 4))
            assert.equal(arg, "L" + dest)
            starts.add(dest)
        }
        const term = short || near || hex === "c3"
        if (term) starts.add(end)
        return {pc, end, term, name: "I.x" + hex.replace("@", "_")}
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

export function scanImage(root: string, output: string) {
    const baseline = blocks(join(root, "x86-64", "bounded.txt"), 240)
    const host = blocks(join(root, "native", "bounded.txt"), 400)
    writeFileSync(output, `-- WRITTEN BY capture/scan.ts from the listings beside this file. Not for reading: run.sh makes it again and compares.
from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from openbase.Vector use Data
from openbase.Block use Target, baseline, host
from openbase.ScanFrame use S, Program, Row, lookup, line, go, stuck
use openbase.ScanIntel as I

abbrev pub image : Target → List Row
image baseline = [
  ${baseline} ]
image host = [
  ${host} ]

abbrev pub after : Target → Data → ℕ → ℕ → S → S
after c a n pc = line (lookup (image c) pc).1 a n

abbrev pub prog : Target → Data → ℕ → Program
prog c a n pc s =
  let row = lookup (image c) pc in
  row.3 row.2 (after c a n pc s)
`)
}

if (import.meta.main) scanImage(Bun.argv[2], Bun.argv[3])
