// Reuse the checker emitter for the two compact reference graphs.
import { compile, print, parameter } from "./emit"
import { loadCode, zero, pair, num, type V } from "../melt/values"
import { antt, index, write } from "./stage"
import { type Method, list, lower } from "./lower"
import { project } from "./inspect"
import { prove } from "./prove"
import { foundation, link } from "./link"

export function input(m: Method, decl: V, x: V, f: V) {
    let stack = pair(pair(zero,pair(num(3),pair(decl,num(m.name)))),pair(num(1),x))
    for (let i=2; i<m.slots+m.code.length; i++) stack = pair(stack,zero)
    return pair(f,pair(stack,num(1)))
}

type Emitted = typeof import("./emit")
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
    const nat = parameter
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
