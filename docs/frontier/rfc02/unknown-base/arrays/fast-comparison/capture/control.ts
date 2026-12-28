// Write Control.antt from the listings of gate and decide. Neither has a loop, so each becomes nested functions, one for each target of
// a jump. The names of the instructions are their bytes.
import { strict as assert } from "node:assert"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

function program(root: string, cpu: string, unit: string, prefix: string) {
    const rows = readFileSync(join(root,cpu,unit+".txt"),"utf8").trim().split("\n")
    const blocks = new Map<number,string>()
    let end = 0
    const starts = new Set([0])
    const code = rows.map(row => {
        const [offset, hex, op, arg] = row.split("\t")
        const pc = Number(offset)
        assert.equal(pc,end)
        assert(/^(?:[0-9a-f]{2})+(?:@[a-z]+)?$/.test(hex))
        end += hex.includes("@") ? 10 : hex.length/2
        let target = -1
        if (op.startsWith("j")) {
            assert(/^(74|77|7d|7f|eb)[0-7][0-9a-f]$/.test(hex))
            target = end + parseInt(hex.slice(2),16)
            assert.equal(arg,"L"+target)
            starts.add(target)
            starts.add(end)
        }
        return {pc,end,target,hex,op}
    })
    assert.equal(end,unit === "gate" ? 160 : 176)
    let body = ""
    for (const {pc,end,target,hex,op} of code.reverse()) {
        const name = prefix + ".x" + hex.replace("@","_")
        if (op === "nop") {
            assert.equal(body,"")
            continue
        }
        if (hex === "c3") {
            body = name
        } else if (target !== -1) {
            assert(blocks.has(target))
            const args = hex.startsWith("eb") ? "" : blocks.get(end)+" "
            body = name+" "+args+blocks.get(target)
        } else {
            assert(body.length)
            body = name+" ("+body+")"
        }
        if (starts.has(pc)) {
            const label = unit+(cpu === "native" ? "H" : "B")+pc
            blocks.set(pc,label)
            blocksText.push("abbrev pub "+label+" : "+prefix+".P\n"+label+" = "+body+"\n")
            body = label
        }
    }
    assert.equal(blocks.size,starts.size)
    return body
}

const blocksText: string[] = []
export function control(root: string, output: string) {
    blocksText.length = 0
    blocksText.push("-- WRITTEN BY capture/control.ts from the listings beside this file. Not for reading: run.sh makes it again and compares.\nfrom openbase.Block use Target, baseline, host\nuse openbase.Judge as D\nuse openbase.Dispatch as G\n")
    for (const [unit,prefix] of [["decide","D"],["gate","G"]]) {
        const b = program(root,"x86-64",unit,prefix)
        const h = program(root,"native",unit,prefix)
        blocksText.push("abbrev pub "+unit+" : Target → "+prefix+".P\n"+unit+" baseline = "+b+"\n"+unit+" host = "+h+"\n")
    }
    writeFileSync(output,blocksText.join("\n"))
}

if (import.meta.main) control(Bun.argv[2],Bun.argv[3])
