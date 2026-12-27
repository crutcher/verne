// The proof experiment's separate compiler is a command line program.
// Expose its private register and printer in a scratch TypeScript copy.
// Only its example driver needs Julia images. Keep the compiler unchanged.
import { resolve } from "node:path"
import { loadCode, zero, pair, num, type V } from "../melt/values"
import { antt, index, read, write } from "./stage"
import { type Method, list, lower } from "./lower"
import { project } from "./inspect"
import { prove } from "./prove"
import { foundation, link } from "./link"

async function emitter(dir: string) {
    const original = resolve(import.meta.dir,"../melt-proof")
    const text = read(original+"/emit.ts").split("if (import.meta.main) {")[0]
        .replace(/^import .* from "\.\.\/melt\/(check|baseline|prepare)";$/gm,"")
        .replaceAll('from "../','from "'+resolve(original,"..")+'/')
    write(dir+"/emit.ts", text + "\nexport { Reg, print }\n")
    return await import(dir+"/emit.ts")
}

export function input(m: Method, decl: V, x: V, f: V) {
    let stack = pair(pair(zero,pair(num(3),pair(decl,num(m.name)))),pair(num(1),x))
    for (let i=2; i<m.slots+m.code.length; i++) stack = pair(stack,zero)
    return pair(f,pair(stack,num(1)))
}

type Emitted = Awaited<ReturnType<typeof emitter>>
type Block = ReturnType<Emitted["compile"]>["blocks"][number]

// Cut any transfer to a terminal block. Exhaustion and return belong to
// the listener. AnTT checks the resulting program including every cut.
function cut(body: Block["body"]): Block["body"] {
    if (body.tag === "line") return {...body,rest:cut(body.rest)}
    if (body.tag === "down") return {...body,yes:cut(body.yes),no:cut(body.no)}
    if (body.tag === "jump") return body.block.state.b.b.n === 0n ? {tag:"leave",why:"terminal"} : body
    throw Error("Unexpected stop " + body.why)
}

export async function certify(dir: string, m: Method, {method,path}: {method:string,path:string}) {
    const { Reg, compile, print } = await emitter(dir)
    const nat = (n: number) => new Reg(true,n)
    const {blocks,tickets} = compile(loadCode(path).root,zero,input(m,nat(1),nat(2),nat(0)))
    if (tickets.length) throw Error("No closed calls expected")
    for (const block of blocks) block.body = cut(block.body)
    const text = print(blocks,tickets)
        .replace("use speed.Step\nfrom speed.Step use step", "from sample."+method+" use step")
        .replace("quiet = C.pair (C.num 0) (C.pair (C.num 0) (C.num 0))","quiet = C.num 0")
    const name = method+"Graph"
    write(dir+"/src/"+name+".antt",text)
    index(dir)
    antt(dir,"check","src/"+name+".antt")
    console.log(name, blocks.length, "blocks checked")
}
if (import.meta.main) {
    const dir = project()
    foundation(dir)
    for (const file of ["f","sum"]) {
        const m = lower(file), {mod,path,groups} = prove(dir,m)
        await certify(dir,m,{method:mod,path})
        link(dir,m,mod,groups)
    }
}
