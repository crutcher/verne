import {appendFileSync, readFileSync, writeFileSync} from "node:fs"
import {basename, join} from "node:path"

// Byte literals avoid changes to spacing, final newlines and invalid UTF-8.
// Use short quoted strings only for ASCII that the checker reads verbatim.
export function literal(data: Buffer) {
    if (data.every(n => (n >= 32 && n <= 126) || [9, 10, 13].includes(n))) {
        return "bytes " + JSON.stringify(data.toString())
    }
    return "[ " + Array.from(data).join(", ") + " ]"
}
export const header = `from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from std.Bool use true
from std.Path use refl, ◌≡◌
from text.TextBytes use bytes
from Rattle.lower.specs.BaseSource use base_process
from sample.Loaded use prelude
from sample.Reference use All, survey

`
export function certify(root: string, project: string, rows: string[][], prefix: string, limit: number, budget: number) {
    let index = 0
    let batch: string[] = []
    let size = 0
    function flush() {
        if (!batch.length) return
        const mod = prefix + (++index)
        writeFileSync(join(project, "src", mod + ".antt"), header + `abbrev cases : List (List ℕ × List ℕ)
cases = [
${batch.join(",\n")}
]

pub accepted : (survey base_process cases).0 ≡ true
unfolding prelude Rattle.cli.specs.candidates_line Rattle.cli.specs.ambiguous_line
accepted = refl

pub checked : All base_process cases
checked = (survey base_process cases).1 accepted
`)
        appendFileSync(join(project, "src/Lib.antt"), "pub mod " + mod + "\n")
        size = 0
        batch = []
    }
    const manifest: string[] = []
    for (const [path, status] of rows) {
        const file = basename(path)
        const src = readFileSync(join(root, path))
        const out = readFileSync(join(root, path.replace(/\.jl$/, ".out")))
        if (batch.length >= limit || size + src.length > budget) flush()
        batch.push("  -- " + file + "\n  (" + literal(src) + ", " + literal(out) + ")")
        size += src.length
        manifest.push([file, status, prefix + (index + 1), src.length].join("\t"))
    }
    flush()
    return manifest
}
