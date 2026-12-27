// Rebuild src/Words.antt and src/Typed.antt from the typed code of rc2, in memory.
// Without --write, the only successful outcome is a byte-for-byte match.
import {strict as assert} from "node:assert"
import {here, julia, run} from "./setup.ts"

// The three builds have to give the same typed code.
const typed = run([...julia("rc2"), "typed.jl"])
for (const target of ["rc1", "host"] as const) assert.equal(run([...julia(target), "typed.jl"]), typed)
const rows = typed.trim().split("\n").map(row => row.split(" "))

// Check the live tuple against the words in the source file that this Julia was built from.
const words = rows.filter(row => row[0] === "words")
assert.equal(words.length, 1)
const literals = words[0].slice(1).map(s => "0x" + s)
const source = run([...julia("rc2"), "-e", 'print(read(Base.find_source_file("special/exp.jl"), String))'])
const body = source.match(/const J_TABLE = \((0x[^)]+)\)/)?.[1]
assert(body && literals.length === 256)
assert.deepEqual(literals, body.split(",").map(s => s.trim()))
const lines: string[] = []
for (let i = 0; i < literals.length; i += 4) {
    lines.push("    " + literals.slice(i, i + 4).join(", "))
}
const data = `-- Numeric data from Julia 1.14.0-rc2, base/special/exp.jl:125–175.
-- Recreate with bun extract.ts --write. Julia license https://julialang.org/license
from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌

unfoldable pub words : List ℕ
words = [
${lines.join(",\n")} ]
`

// Only these operations and widths occur on the checked path. Signed
// values are represented by their bit patterns, as are unsigned values.
const registers = new Map([["x", "Float64"]])
const choices = ["f", "u", "l", "a", "b", "c", "s"]
const instructions: string[] = []
const under: string[] = []
const usual: string[] = []
function translate(type: string, op: string, args: string[]): string {
    const operands = args.map(x => {
        if (registers.has(x)) return x
        if (/^f[0-9a-f]{16}$/.test(x)) return "(F.of_bits F.binary64 0x" + x.slice(1) + ")"
        if (/^n[0-9]+$/.test(x)) return x.slice(1)
        if (["Float64", "Int32", "Int64", "UInt64", "table"].includes(x)) return x
        throw Error("Unrecognized operand " + x)
    })
    const [x, y, z] = operands
    const sig = type + " " + op + " " + args.length
    switch (sig) {
        case "Float64 muladd_float 3":
            assert(choices.length > 0)
            return `madd ${choices.shift()} ${x} ${y} ${z}`
        case "Float64 sub_float 2": return `F.sub F.binary64 ${x} ${y}`
        case "Float64 add_float 2": return `F.add F.binary64 ${x} ${y}`
        case "Float64 mul_float 2": return `F.mul F.binary64 ${x} ${y}`
        case "Float64 abs_float 1": return `F.with_sign false ${x}`
        case "Bool eq_float 2": return `F.eq ${x} ${y}`
        case "Bool sle_int 2": return `signed_le ${x} ${y}`
        case "Bool le_float 2": return `F.le ${x} ${y}`
        case "Bool not_int 1": return `not ${x}`
        case "Float64 bitcast 2":
            assert.equal(x, type)
            return `F.of_bits F.binary64 ${y}`
        case "UInt64 bitcast 2": case "Int64 bitcast 2":
            assert.equal(x, type)
            return `F.to_bits F.binary64 ${y}`
        case "Int32 trunc_int 2":
            assert.equal(x, type)
            return `(${y} % (2 ^ 32))`
        case "Int64 sext_int 2": case "UInt64 sext_int 2":
            assert(x === type && registers.get(y) === "Int32")
            return `extend ${y}`
        case "Int32 ashr_int 2":
            assert(registers.get(x) === type && y === "8")
            return `(extend ${x} / (2 ^ ${y})) % (2 ^ 32)`
        case "UInt64 lshr_int 2": return `${x} / (2 ^ ${y})`
        case "Int64 shl_int 2": case "UInt64 shl_int 2": return `(${x} * (2 ^ ${y})) % (2 ^ 64)`
        case "Int64 add_int 2": case "UInt64 add_int 2": return `(${x} + ${y}) % (2 ^ 64)`
        case "Int64 and_int 2": case "UInt64 and_int 2": return `bit_and ${x} ${y}`
        case "UInt64 or_int 2": return `bit_or ${x} ${y}`
        case "UInt64 getfield 2":
            assert(x === "table" && y === "v10")
            return `word (${y} - 1)`
        default: throw Error("Unrecognized signature " + sig)
    }
}
for (const [id, type, op, ...args] of rows) {
    if (id === "words") continue
    assert(/^[0-9]+$/.test(id))
    const group = +id <= 26 ? instructions : +id >= 49 ? usual : under
    group.push(`    let v${id} = ${translate(type, op, args)} in`)
    registers.set("v" + id, type)
}
assert.equal(choices.length, 0)
assert.equal(instructions.length, 26)
assert.equal(usual.length, 5)
assert.equal(under.length, 13)
const graph = `-- Generated from rc2 typed instructions by bun extract.ts --write.
-- The prefix exposes the one-based table index. The two paths share it.
-- Return selects the result with the five tests in the typed graph.
from Prim.Native.Nat use bit_and, bit_or, ℕ, ◌%◌, ◌*◌, ◌+◌, ◌-◌, ◌/◌, ◌^◌
from native.Bool use leb, ltb
from own.Ops use madd
from own.Table use word
use RattleFloats.Ieee as F
from std.Bool use Bool, cond, false, not, ◌&&◌

abbrev pub extend : ℕ → ℕ
extend n = cond (ltb n (2 ^ 31)) n (n + ((2 ^ 64) - (2 ^ 32)))

abbrev pub signed_le : ℕ → ℕ → Bool
signed_le m n = leb ((m + (2 ^ 63)) % (2 ^ 64)) ((n + (2 ^ 63)) % (2 ^ 64))

abbrev pub prefix : Bool → Bool → Bool → Bool → Bool → Bool → Bool → F.Float →
    Bool × ℕ × ℕ × F.Float
prefix f u l a b c s x =
${instructions.join("\n")}
    (v26, v10, v7, v23)

abbrev pub path : Bool → Bool → Bool → Bool → Bool → Bool → Bool → F.Float →
    Bool × ℕ × F.Float
path f u l a b c s x =
    let (v26, v10, v7, v23) = prefix f u l a b c s x in
${usual.join("\n")}
    (v26, v10, v53)

abbrev pub tests_on : F.Float → ℕ → Bool × Bool × Bool × Bool
tests_on x v7 =
${under.slice(0,6).join("\n")}
    (v29, v32, v35, v39)

-- Expose the value just before the multiplication that can round again.
abbrev pub padded : ℕ → F.Float → F.Float
padded v7 v23 =
${under.slice(6,12).join("\n")}
    v46

-- Here the first component must be true. It includes all five branch tests.
abbrev pub gradual : Bool → Bool → Bool → Bool → Bool → Bool → Bool → F.Float →
    Bool × ℕ × F.Float
gradual f u l a b c s x =
    let (v26, v10, v7, v23) = prefix f u l a b c s x in
    let (v29, v32, v35, v39) = tests_on x v7 in
    let v46 = padded v7 v23 in
${under.slice(12).join("\n")}
    (v26 && not v29 && not v32 && not v35 && v39, v10, v47)

abbrev pub select : Bool → Bool → Bool → Bool → Bool → F.Float → F.Float → F.Float → F.Float
select v26 v29 v32 v35 v39 x v47 v53 =
    cond v26 (cond v29 x (cond v32 (F.inf false) (cond v35 (F.of_bits F.binary64 0)
        (cond v39 v47 v53)))) v53

abbrev pub returned : Bool → Bool → Bool → Bool → Bool → Bool → Bool → F.Float → F.Float
returned f u l a b c s x =
    let (v26, _, v7, _) = prefix f u l a b c s x in
    let (v29, v32, v35, v39) = tests_on x v7 in
    select v26 v29 v32 v35 v39 x (gradual f u l a b c s x).2 (path f u l a b c s x).2
`

for (const [target, text] of [["src/Words.antt", data], ["src/Typed.antt", graph]]) {
    const file = here + "/" + target
    if (Bun.argv.includes("--write")) await Bun.write(file, text)
    assert.equal(await Bun.file(file).text(), text, target + " differs from rc2")
}
console.log("typed code, the same in all three builds: 44 instructions and 256 table words give src/Typed.antt and src/Words.antt")
