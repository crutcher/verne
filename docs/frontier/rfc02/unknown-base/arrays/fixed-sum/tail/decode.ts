// The live wrapper's fast arm joins this suffix with its rows trace
// in XMM0. Keep PCs relative to CMP RCX,RAX. The header's 14-byte
// fallback is a gap in this walk. An attempted jump into it fails.
import { strict as assert } from "node:assert"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

function image(root: string, cpu: string, single: boolean, start: number, size: number) {
    const path = join(root,cpu,single ? "short32.txt" : "short64.txt")
    const starts = new Set([0,144])
    let end = 0
    const code = readFileSync(path,"utf8").trimEnd().split("\n")
        .filter(row => Number(row.split("\t")[0]) >= start).map(row => {
        const [offset, hex, op, arg] = row.split("\t")
        const pc = Number(offset) - start
        assert.equal(pc,end)
        assert(/^(?:[a-f0-9]{2})+$|^48b8@(?:nan|fixed)$/.test(hex))
        end += hex.includes("@") ? 10 : hex.length / 2
        const branch = /^(?:(?:72|74|75|eb)..|0f84........)$/.test(hex)
        assert.equal(branch,op.startsWith("j"))
        if (branch) {
            const b = Buffer.from(hex,"hex")
            const target = end + (b.length === 2 ? b.readInt8(1) : b.readInt32LE(2))
            assert.equal(arg, "L" + (target + start))
            starts.add(target)
        }
        if (/^(?:f[23]|c5(?:fa|fb|f2|f3))/.test(hex))
            assert(single ? /^(?:f30f|c5fa|c5f2)/.test(hex) : /^(?:f20f|c5fb|c5f3)/.test(hex))
        const term = branch || hex === "c3"
        if (term) starts.add(end)
        return {pc,end,hex,term}
    })
    assert.equal(end + start,size)
    assert.equal(code[0].hex,"4839c1")
    assert.deepEqual(code.filter(x=>x.pc>=30 && x.pc<44).map(x=>x.hex),
                     ["48b8@fixed","ffd0","5d","c3"])
    const stop = code.find(x=>x.pc>=144 && x.hex==="c3")!.end
    const core: string[] = []
    const repair: string[] = []
    const part = single ? "F" : "D"
    let first = 0
    let body: string[] = []
    function emit(next: number, branch: string) {
        assert(starts.delete(first))
        const ops = body.length ? "[ " + body.join(", ") + " ]" : "[]"
        const post = first >= 144 && first < stop
        if (first === 144) core.push("(144, [], 144, I.done)")
        const row = `(${first}, ${ops}, ${next}, ${branch})`
        if (post) repair.push(row)
        else if (first !== 30) core.push(row)
        body = []
        first = next
    }
    for (const x of code) {
        const post = x.pc >= 144 && x.pc < stop
        if (starts.has(x.pc) && body.length)
            emit(x.pc,first >= 144 && first < stop ? part + ".go" : "I.fall")
        let name = (post ? part : "I") + ".x" + x.hex.replace("@","_")
        if (post && (x.hex==="720e" || x.hex==="c5f877"))
            name = "I.x" + x.hex + (single ? "_32" : "_64")
        if (x.term) emit(x.end,name)
        else body.push(name)
    }
    emit(end,"I.stop")
    assert.equal(starts.size,0)
    return {core:"[\n  " + core.join(",\n  ") + " ]",
            repair:"[\n  " + repair.join(",\n  ") + " ]"}
}

export function tail(root: string, src: string) {
    const s = image(root,"x86-64",true,274,480)
    const d = image(root,"x86-64",false,248,464)
    const ss = image(root,"native",true,357,560)
    const dd = image(root,"native",false,515,736)
    const common = `from std.List use List, [], ◌∷◌
from openbase.Block use Target, baseline, host
use openbase.TailIntel as I
`
    writeFileSync(join(src,"TailImage.antt"),common + `from openbase.Kind use Precision, f32, f64

abbrev pub image : Precision → Target → List I.Row
image f32 baseline = ${s.core}
image f32 host = ${ss.core}
image f64 baseline = ${d.core}
image f64 host = ${dd.core}
`)
    writeFileSync(join(src,"RepairImage.antt"),common + `use openbase.FrontIntel as F
use openbase.EntryIntel as D

abbrev pub single : Target → List F.Row
single baseline = ${s.repair}
single host = ${ss.repair}

abbrev pub double : Target → List D.Row
double baseline = ${d.repair}
double host = ${dd.repair}
`)
}

if (import.meta.main) tail(Bun.argv[2],Bun.argv[3])
