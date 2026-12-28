// An independent check of the projection on the exact installed rows.
// Explore *both* successors of every conditional. Merge only identical
// stack and lane states. This is executable evidence, outside AnTT.
import {strict as assert} from "node:assert"
import {readFileSync} from "node:fs"
import {join} from "node:path"

interface Row {
    pc: number
    op: string
    args: string[]
}
const leaf = new Set(["ordered","lanes4","lanes8","slab"])
const ops = new Set(("add addsd and bzhi call cmp dec inc jae jb je jge jl jle jmp jne lea " +
    "mov movabs movq movsd neg nop not pop push pxor ret shr sub test vaddpd vaddsd " +
    "vextractf128 vhaddpd vinsertf128 vmovq vmovsd vmovupd vperm2f128 vpxor vshufpd " +
    "vunpckhpd vunpcklpd vzeroupper xor").split(" "))

// A live bit owes one use of its partial expression. A write may
// overwrite a register only after all its live lanes have been read.
// Dead copies such as XMM1[1] in the final swap carry no obligation.
function consume(row: Row, live: number[]) {
    const {op,args} = row
    const [d,x,y,m] = args
    function reg(name: string) {
        assert(/^[xy]mm[0-7]$/.test(name))
        return Number(name.at(-1))
    }
    function take(name: string, mask: number) {
        const k = reg(name)
        assert.equal(live[k] & mask, mask, "reuse at "+row.pc)
        live[k] ^= mask
    }
    function write(mask: number) {
        const k = reg(d)
        assert.equal(live[k],0,"lost load at "+row.pc)
        live[k] = mask
    }
    function binary(mask: number) {
        take(x,mask)
        take(y,mask)
    }
    switch (op) {
        case "movsd": case "vmovsd":
            assert(x.startsWith("qword ptr [rax"))
            return write(1)
        case "vmovupd":
            assert(x.startsWith("ymmword ptr [rax"))
            return write(15)
        case "addsd": case "vaddsd": {
            const rhs = y ?? x
            take(y ? x : d,1)
            if (!rhs.startsWith("qword ptr [")) take(rhs,1)
            return write(1)
        }
        case "vunpcklpd": binary(5); return write(15)
        case "vunpckhpd": binary(10); return write(15)
        case "vinsertf128": assert.equal(m,"1"); binary(3); return write(15)
        case "vperm2f128": assert.equal(m,"49"); binary(12); return write(15)
        case "vextractf128": assert.equal(y,"1"); take(x,12); return write(3)
        case "vaddpd": {
            const mask = d.startsWith("y") ? 15 : 3
            binary(mask)
            return write(mask)
        }
        case "vhaddpd": binary(3); return write(3)
        case "vshufpd":
            assert.equal(m,"1")
            assert.equal(x,y)
            take(x,2)
            return write(1)
        case "vzeroupper": assert(live.every(mask=>mask<4)); return
        case "ret": assert.deepEqual(live,[1,0,0,0,0,0,0,0]); return
        default: assert(args.every(x=>!/[xy]mm/.test(x)))
    }
}

function audit(root: string, cpu: string, name: string) {
    const rows = readFileSync(join(root,cpu,name+".txt"),"utf8").trimEnd().split("\n").map(line=>{
        const [pc,,op,args=""] = line.split("\t")
        return {pc:Number(pc),op,args:args.split(", ")}
    })
    const seen = new Map<number,string>()
    let lowest = 0
    let returns = 0
    function walk(i: number, stack: string[], live: number[]) {
        const row = rows[i]
        assert(row)
        const {pc,op,args} = row
        assert(ops.has(op))
        const state = JSON.stringify([stack,live])
        if (seen.has(pc)) return assert.equal(state,seen.get(pc),name+" join at "+pc)
        seen.set(pc,state)
        if (leaf.has(name)) consume(row,live)
        // RBP denotes stack[0] in every body. Track pushes, reservation,
        // calls and pops. Only leaf routines may spill in the red zone.
        const [d,x] = args
        if (op==="push") {
            if (!i) assert.equal(d,"rbp")
            stack.push(d)
        } else if (op==="pop") {
            assert.equal(stack.pop(),d)
        } else if (op==="call") {
            assert(!leaf.has(name))
            assert.equal(stack.length%2,1)
        } else if (d==="rbp") {
            assert.equal(pc,1)
            assert.equal(op,"mov")
            assert.equal(x,"rsp")
        } else if (d==="rsp") {
            assert.equal(Number(x)%8,0)
            assert(op==="add" || op==="sub")
            for (let k=0;k<Number(x)/8;k++)
                if (op==="sub") stack.push("free")
                else assert.equal(stack.pop(),"free")
        } else if (d.includes("[") && !["nop","test","cmp"].includes(op)) {
            assert(["mov","vmovsd","movsd"].includes(op))
            const spill = d.match(/^qword ptr \[rbp - (\d+)\]$/)
            assert(spill && stack[0]==="rbp")
            const slot = Number(spill[1])/8
            assert(Number.isInteger(slot))
            if (slot < stack.length) assert.equal(stack[slot],"free")
            else assert(leaf.has(name) && slot < stack.length+16)
            lowest = Math.max(lowest,8*(slot+1))
        }
        lowest = Math.max(lowest,8*stack.length)
        if (op==="ret") {
            assert.equal(stack.length,0)
            returns++
            return
        }
        if (op.startsWith("j")) {
            assert(/^L\d+$/.test(d))
            walk(rows.findIndex(r=>r.pc===Number(d.slice(1))),stack.slice(),live.slice())
            if (op==="jmp") return
        }
        walk(i+1,stack,live)
    }
    walk(0,[],Array(8).fill(0))
    assert(returns>0)
    assert(rows.every(r=>r.op==="nop" || seen.has(r.pc)))
    return name+"="+lowest
}

export function effects(root: string) {
    for (const cpu of ["x86-64","native"]) {
        const names = ["sum8","node","ordered","lanes4","lanes8"]
        if (cpu==="native") names.push("packed16","slab")
        console.log(cpu,"lane flow and private stack bytes",names.map(name=>audit(root,cpu,name)).join(" "))
    }
}
if (import.meta.main) effects(Bun.argv[2])
