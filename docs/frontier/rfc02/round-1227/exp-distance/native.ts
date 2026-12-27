// Extract the low-lane arithmetic from the installed x86-64 method.
// Use native.jl to read the instruction stream and resolve memory operands.
import {strict as assert} from "node:assert"

const proc = Bun.spawnSync([
    (process.env.JULIAS ?? "/opt") + "/julia-1.14.0-rc2/bin/julia",
    "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64", "native.jl",
], {env: {...process.env, OPENBLAS_NUM_THREADS: "1", JULIA_NUM_GC_THREADS: "1"}})
if (proc.exitCode !== 0) throw Error(proc.stderr.toString())
const stream = proc.stdout.toString().trim().split("\n")
let cursor = 0
function match(lines: string) {
    for (const line of lines.trim().split("\n")) {
        assert.equal(stream[cursor++], line)
    }
}

// The first loads are a runtime poll. No register they set is used
// before it is overwritten. The argument arrives in the low half of xmm0.
match(`0 push rbp
1 mov rbp, rsp
4 mov rax, qword ptr [r13 + 16]
8 mov rax, qword ptr [rax + 16]
12 mov rax, qword ptr [rax]`)
const reg = new Map([["xmm0", "x"]])
function get(r: string) {
    const value = reg.get(r)
    assert(value, "Read before assignment: " + r)
    return value
}
const assignments: string[] = []
function set(dst: string, rhs: string, line: string) {
    const id = "v" + line.split(" ")[0]
    assignments.push("    let " + id + (/^\d+$/.test(rhs) ? " : ℕ" : "") + " = " + rhs + " in  -- " + line)
    reg.set(dst, id)
}

// Walk the straight-line block in order. Give each new value the byte
// offset of its defining instruction. Keep both operand orders intact.
while (cursor < stream.length && !stream[cursor].startsWith("219 ")) {
    const line = stream[cursor++]
    const [, pc, op, dst, src] = line.match(/^(\d+) (\w+) (\w+), (.+)$/) ?? []
    assert(pc, line)
    const write = (expr: string) => set(dst, expr, line)
    const literal = src.match(/^qword ptr (0x[0-9a-f]{16})$/)?.[1]
    switch (op) {
        case "movsd": case "mulsd": case "addsd": {
            assert(/^xmm[1-4]$/.test(dst))
            if (!literal) assert(/^xmm[0-4]$/.test(src))
            const y = literal ? "(bits " + literal + ")" : get(src)
            if (op === "movsd") write(y)
            else write((op === "mulsd" ? "times " : "plus ") + get(dst) + " " + y)
            break
        }
        case "lea":
            assert.equal(line, "35 lea rcx, base")
            reg.set(dst, "base")
            break
        case "movq":
            if (dst === "rax") write("F.to_bits F.binary64 " + get(src))
            else {
                assert(/^xmm[1-4]$/.test(dst))
                write("bits " + get(src))
            }
            break
        case "movzx":
            assert.equal(line, "47 movzx edx, al")
            set("rdx", get("rax") + " % 256", line)
            break
        case "sar":
            assert.equal(line, "50 sar eax, 8")
            set("rax", "(extend (" + get("rax") + " % (2 ^ 32)) / 256) % (2 ^ 32)", line)
            break
        case "movabs":
            if (pc === "89") {
                assert.equal(dst, "rsi")
                reg.set(dst, "offset") // native.jl checked all 256 words at base + offset.
            } else {
                assert(/^\d+$/.test(src))
                write(src)
            }
            break
        case "add":
            assert.equal(line, "99 add rsi, rcx")
            assert(get(dst) === "offset" && get(src) === "base")
            reg.set(dst, "table")
            break
        case "mov":
            assert.equal(line, "102 mov rcx, qword ptr [rsi + 8*rdx]")
            assert.equal(get("rsi"), "table")
            write("word " + get("rdx"))
            break
        case "and": case "or":
            write("bit_" + op + " " + get(dst) + " " + get(src))
            break
        case "shr":
            assert.equal(line, "137 shr rcx, 8")
            write(get(dst) + " / 256")
            break
        default: throw Error("Unrecognized instruction " + line)
    }
}
assert.equal(get("xmm0"), "x")
assert.equal(get("rax"), "v50")
assert.equal(get("xmm2"), "v215")

// The mask clears the sign. JAEs after UCOMISD require an ordered
// comparison. The xor on the zero path preserves those flags.
match(`219 movapd xmm1, xmmword ptr 0x7fffffffffffffff
227 andpd xmm1, xmm0
231 movsd xmm3, qword ptr 0x4086232bdd7abcd2
239 ucomisd xmm3, xmm1
243 jae L284
245 ucomisd xmm0, xmm0
249 jp L301
251 ucomisd xmm0, qword ptr 0x40862e42fefa39f0
259 jae L303
261 movsd xmm1, qword ptr 0xc0874910d52d3052
269 ucomisd xmm1, xmm0
273 xorpd xmm0, xmm0
277 jae L301
279 cmp eax, -53
282 jle L313
284 shl rax, 52
288 movq rcx, xmm2
293 add rcx, rax
296 movq xmm0, rcx
301 pop rbp
302 ret
303 movsd xmm0, qword ptr 0x7ff0000000000000
311 pop rbp
312 ret
313 add eax, 53
316 shl rax, 52
320 movq rcx, xmm2
325 add rcx, rax
328 movq xmm0, rcx
333 mulsd xmm0, qword ptr 0x3ca0000000000000
341 pop rbp
342 ret
343 nop word ptr [rax + rax]`)
assert.equal(cursor, stream.length)
const text = `-- Extracted from the rc2 x86-64 disassembly by bun native.ts --write.
-- Values are named after instruction offsets. Only the low lane is used.
from Prim.Native.Nat use bit_and, bit_or, ℕ, ◌%◌, ◌*◌, ◌+◌, ◌/◌, ◌^◌
from own.Table use word
from own.Typed use extend, signed_le
use RattleFloats.Ieee as F
from std.Bool use cond, false, not

abbrev bits : ℕ → F.Float
bits = F.of_bits F.binary64

abbrev times : F.Float → F.Float → F.Float
times = F.mul F.binary64

abbrev plus : F.Float → F.Float → F.Float
plus = F.add F.binary64

abbrev pub block : F.Float → ℕ × F.Float
block x =
${assignments.join("\n")}
    (v50, v215)

-- Offsets 284–296 and 316–328 are the same four instructions.
abbrev pub adjust : ℕ → F.Float → F.Float
adjust k y = bits ((F.to_bits F.binary64 y + ((k * (2 ^ 52)) % (2 ^ 64))) % (2 ^ 64))

-- At 279 the comparison is signed. The add at 313 writes a 32-bit register.
abbrev pub tail : F.Float → ℕ → F.Float → F.Float
tail x k y =
    cond (F.le (F.with_sign false x) (bits 0x4086232bdd7abcd2)) (adjust k y)
    (cond (not (F.eq x x)) x
    (cond (F.le (bits 0x40862e42fefa39f0) x) (bits 0x7ff0000000000000)
    (cond (F.le x (bits 0xc0874910d52d3052)) (bits 0)
    (cond (signed_le (extend k) 18446744073709551563)
          (times (adjust ((k + 53) % (2 ^ 32)) y) (bits 0x3ca0000000000000))
          (adjust k y)))))

abbrev pub machine : F.Float → F.Float
machine x = let (k, y) = block x in tail x k y
`
const file = "src/Machine.antt"
if (Bun.argv.includes("--write")) await Bun.write(file, text)
assert.equal(await Bun.file(file).text(), text, file + " differs from the installed specialization")
console.log("rc2 matched 352 disassembled bytes, 256 table words and the x86-64 model")
