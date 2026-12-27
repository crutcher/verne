// Compare what was lowered with the bodies actually visited. The trace
// printer calls the current one-turn listener with the prelude loaded.
import { read, write } from "./stage"

export function driver(op: string, src: string, file?: string) {
    const exe = process.env.LOWER ?? process.env.EVAL_WORK + "/lower"
    const input = file===undefined ? [src] : [src,file]
    const words = input.map(x=>Buffer.from(x).toString("hex")).join(" ")
    const r = Bun.spawnSync([exe], {stdin: Buffer.from(op+" "+words+"\n")})
    const hex = r.stdout.toString().trim()
    if (!r.success || !/^(?:[a-f0-9A-F]{2})+$/.test(hex)) throw Error("driver failed for "+op)
    return Buffer.from(hex,"hex").toString()
}

export const ir = (src: string) => driver("ir",src)
const body = (s: string) => s.split("\nbody\n")[1].split("\ntop\n")[0].trimEnd()
const range = (a: number, b: number) => Array.from({length:b-a+1}, (_,i)=>i+a)
const trip = range(6,21)

export function controls(dir: string) {
    const source = (id: string) => read(import.meta.dir+"/"+id+".jl")
    function trace(id: string, src: string, result: string) {
        const text = driver("trace",src)
        write(dir+"/"+id+".trace",text)
        const printed = ir(src)
        write(dir+"/"+id+".ir",printed)
        const prelude = Number(/^prelude (\d+)/.exec(text)?.[1])
        if (!(prelude>0) || !text.endsWith(result+"\n")) throw Error(id+" unexpected run\n"+text.slice(-400))
        const turns = [...text.matchAll(/^turn (\d+) (\d+) (\d+)$/gm)].map(([,a,b,c])=>[+a,+b,+c])
        const methods = turns.filter(([k])=>k>0)
        const base = methods.filter(([k])=>k<=prelude).length
        console.log(id,prelude,"prelude bodies,",base,"turns inside them,",methods.length,"method turns,",result)
        return {text,prelude,methods,turns,printed}
    }
    const vector = trace("vector",source("vector"),"refused R2500")
    if (vector.methods.length || vector.turns.map(t=>t[1]).join()!=="1,2,3" ||
        !vector.text.includes("latestworld\nMain.Vector\n")) throw Error("Vector failed elsewhere")
    const readSrc = source("read")
    const index = trace("read",readSrc,"thrown Unsupported")
    if (index.methods.length || !index.text.includes("Main.r\nunreachable\n")) throw Error("Vector literal changed")
    const get = readSrc.replace("[1, 2]","(1, 2)")
    for (const i of [0,1,2,3]) {
        const row = trace("index"+i,get.replace("), 2)","), "+i+")"),i===0 || i===3 ? "thrown BoundsError" : "result i"+i)
        if (!row.text.includes(body(index.printed)+"\n")) throw Error("Different getindex code")
    }
    const tuple = source("vector").replace("::Vector{Int64}","")
    for (const size of [0,1,2,3,5]) {
        const values = range(1,size).join(",")+(size===1?",":"")
        const src = tuple.replace("[1, 2, 3]","("+values+")")
        const t = trace("tuple"+size,src,"result i"+(size*(size+1)/2).toString(16))
        const expected = [...range(1,5),...Array(size).fill(trip).flat(),...range(6,9),22,23]
        if (t.methods.some(([k])=>k!==t.prelude+1) || t.methods.map(t=>t[1]).join()!==expected.join() ||
            !t.text.includes(body(vector.printed)+"\n")) throw Error("Different loop or path at "+size)
    }
    const call = trace("call",source("call"),"result i2a")
    const pcs = call.methods.map(([k,i])=>(k-call.prelude)+"."+i)
    if (pcs.join()!=="2.1,2.2,2.3,1.1,1.2,1.3,1.4,2.4" || call.methods[3][2]!==call.methods[7][2])
        throw Error("Wrong call or return")
    return {loop:body(vector.printed), read:body(index.printed), wrapper:call.printed.split("\nbody\n")[2].split("\ntop\n")[0]}
}
if (import.meta.main) controls(process.env.EVAL_WORK!)
