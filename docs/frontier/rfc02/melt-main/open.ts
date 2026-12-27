// Compile a representative with one body and a private process. The
// lifting proof says when its prefixes work in the original process.
import { resolve } from "node:path"
import { type V, type Code, calc, pair, num, zero, nil, cons, equal, field, loadData, loadCode } from "../melt/values"
import { run, stats } from "../melt/counter"
import { compile, parameter, isReg } from "./emit"
import { check, finished, product, some, int, going, put, triple } from "./graphs"
import { wire } from "./wire"
import { read, write } from "./stage"
import { programs } from "./programs"

export type Name = "f"|"sum"|"tuple"|"vector"
export type Graph = ReturnType<typeof compile>
const list = (xs: V[]) => xs.reduceRight((tail,x)=>cons(x,tail),nil)
const bytes = (hex:string) => list([...Buffer.from(hex,"hex")].map(n=>num(n)))
const tupleValue = (xs:string[]) =>
    pair(num(4),product(xs.reduceRight((tail,x)=>pair(num(18),product(int(num(BigInt(x))),tail)),pair(num(17),zero))))

// The constructor numbers in Codec. Every printed observation must
// have a known tag. Never compare a placeholder in place of a cell.
function cell(s:string): V {
    if (s==="_") return nil
    if (s==="n") return some(pair(num(3),zero))
    if (s==="t" || s==="f") return some(pair(num(2),product(pair(num(s==="t"?1:0),zero))))
    let m
    if (m=/^i(\d+)$/.exec(s)) return some(int(num(BigInt(m[1]))))
    if (m=/^F(\d+):([0-9a-f]+)$/.exec(s)) return some(pair(num(6),product(num(BigInt(m[1])),bytes(m[2]))))
    if (m=/^R(\d+):(\d+):([0-9a-f]+)$/.exec(s))
        return some(pair(num(10),product(num(BigInt(m[1])),num(BigInt(m[2])),bytes(m[3]))))
    if (m=/^\(((?:\d+,)+)\)$/.exec(s)) return some(tupleValue(m[1].slice(0,-1).split(",")))
    throw Error("Unknown value "+s)
}

function snapshot(line:string) {
    const [meta,bound,sl,vs,h] = line.split(" |")
    const [tag,code,pc,fuel,...rest] = meta.split(" ")
    // After fuel come three worlds, two binding counts, store, decls,
    // table, bodies, heap, callers, trace, pending, statics, and the
    // three operator values. Only the guard fields constrain entry.
    if (tag!=="state" || rest.length!==17 || rest[11]!=="0" || rest[12]!=="false") throw Error("Busy state "+line)
    return {bound,code,pc:+pc,fuel:BigInt(fuel),rest,slots:sl.trim().split(" "),values:vs.trim().split(" "),heap:h.trim().split(" ")}
}
type Snapshot = ReturnType<typeof snapshot>

function series(trace:string,body:string) {
    // Match the prefix in Lift.select. Skip the display's slot names
    // and leave the last statement to the listener.
    const target=body.split("\n").slice(1,-1)
    const lines = trace.trimEnd().split("\n")
    const states:Snapshot[] = []
    for (let i=0;i<lines.length;i++) {
        if (lines[i]!=="begin") continue
        const end = lines.indexOf("end",i+1)
        if (end<0) throw Error("Missing method")
        if (!lines[i+1].startsWith("slots ") || target.some((stmt,j)=>stmt!==lines[i+2+j])) continue
        if (states.length) throw Error("Multiple matches")
        // A write, request or call would break this contiguous run.
        for (let j=end+1;lines[j]?.startsWith("state ");j++) {
            const next=snapshot(lines[j])
            if(states.length && next.code!==states[0].code) break
            states.push(next)
        }
    }
    if (!states.length) throw Error("No call to "+target.join("\n"))
    return states
}

export function shape(dir:string,name:Name) {
    const spec = name==="tuple" || name==="vector" ? "tuple3" : name
    const body = read(dir+"/"+spec+".ir").split("\nbody\n")[1].split("\ntop\n")[0].trimEnd()
    const slots = body.split("\n")[0].slice(6).split(",").length
    const values = body.split("\n").length-1
    if (!body.endsWith("return %"+(values-1))) throw Error("Expected final return")
    return {body,slots,values}
}

// Keep the actual self, scratch slots and SSA cells as independent
// opaque registers. The checker will see any attempt to inspect one.
function representative(dir:string,name:Name) {
    const input = loadData(dir+"/inputs.nf")
    const data = name==="f"?input.a:name==="sum"?input.b.a:name==="tuple"?input.b.b.b.a:loadData(dir+"/vector.nf")
    const state = data.b.b.a, m = field(state,3), frame = field(m,0), p=field(m,1)
    const {body,slots,values} = shape(dir,name)
    const xs = Array.from({length:slots===5?3:1},(_,i)=>parameter(i+1))
    const arg = field(frame,0).b.b.b.a
    let process = p, actual = some(int(xs[0]))
    if (name==="tuple") actual=some(triple(arg,xs))
    if (name==="vector") {
        actual=arg
        const heap=field(p,4), mem=heap.b.a
        const fresh=pair(mem.a,put(mem.b,1,list(xs.map(x=>some(int(x))))))
        process=put(p,4,cons(fresh,heap.b.b))
    }
    const carry = Array.from({length:slots-1+values},(_,i)=>parameter(i,false))
    const live = product(list([carry[0],actual,...carry.slice(1,slots-1)]), list(carry.slice(slots-1)),nil)
    const activation = put(put(m,0,live),1,process)
    const initial = going(put(put(state,2,parameter(0)),3,activation))
    return {q:data.a,initial,body,slots,values}
}

function argument(name:Name,s:Snapshot) {
    const x=s.slots[1]
    if (name==="vector") {
        if (!/^R47:\d+:[a-f0-9]+$/.test(x) || s.heap[1]!=="3" || s.heap.length!==5) throw Error("Vector guard")
        return s.heap.slice(2).map(word)
    }
    if (name==="tuple") {
        if (!/^\(\d+,\d+,\d+,\)$/.test(x)) throw Error("Tuple guard")
        return x.slice(1,-2).split(",").map(BigInt)
    }
    return [word(x)]
}
function word(x:string) {
    if (!/^i\d+$/.test(x)) throw Error("Expected an Int64")
    return BigInt(x.slice(1))
}

function replay(root:Code, name:Name, pattern:ReturnType<typeof representative>, graph:Graph,
        trace:string, count:number) {
    const {body,slots,values,q}=pattern
    const states=series(trace,body), s=states[0]
    const ops=["F"+count+":2b","F"+(count+16)+":3c","F"+(count+1)+":2d"]
    if (s.pc!==1 || s.slots.length!==slots || s.values.length!==values ||
        ops.slice(0,name==="sum"?3:1).some((x,i)=>s.rest[14+i]!==x)) throw Error("Entry guard "+name)
    const inputs=argument(name,s)
    // If every lookup misses in Main, find compares every name.
    const probes=s.bound==="000"?Number(s.rest[3])*(name==="sum"?3:1):"unknown"
    let ns = [s.fuel,...inputs].map(num), vs = [s.slots[0],...s.slots.slice(2),...s.values].map(cell)
    let block=graph.blocks[0]
    function build(v:V):V {
        if (!v.open) return v
        if (isReg(v)) return v.natural?ns[v.i]:vs[v.i]
        return pair(build(v.a),build(v.b))
    }
    let image=build(block.state)
    const cache=new Map()
    for (const [j,t] of states.entries()) {
        const a=image.b.a, fr=field(field(a,3),0)
        const sl=t.slots.map(cell), ss=t.values.map(cell)
        // Reinstall the reference in slot 2 and its only copy, SSA 3
        // once that statement has run. The proof checks these indices.
        let projected = field(fr,0), results = field(fr,1)
        if (name==="vector") {
            const back=(xs:V,i:number):V=>i?cons(xs.b.a,back(xs.b.b,i-1)):cons(cell(s.slots[1]),xs.b.b)
            projected=back(projected,1)
            if (t.pc>=4) results=back(results,2)
        }
        if (finished(image) || t.code!==s.code || t.bound!==s.bound || t.rest.join()!==s.rest.join() || t.heap.join()!==s.heap.join() ||
            BigInt(t.pc)!==field(a,1).n || t.fuel!==field(a,2).n || !equal(projected,list(sl)) || !equal(results,list(ss)))
            throw Error(name+" disagrees at turn "+j+" pc "+t.pc)
        if (j===states.length-1) {
            if (t.pc!==values || block.body.tag!=="leave") throw Error("No return boundary")
            break
        }
        let b=block.body
        while (b.tag==="down" || b.tag==="line") {
            if (b.tag==="down") {
                const n=ns[b.from].n
                if(n)ns[b.to]=num(n-1n)
                b=n?b.no:b.yes
            } else {
                const l=b.line
                if(l.tag!=="arith")throw Error("Unexpected inspection "+l.tag)
                ns[l.to]=num(calc(l.op,build(l.a).n,build(l.b).n))
                b=b.rest
            }
        }
        if(b.tag!=="jump") throw Error(name+" left at "+j+" pc "+t.pc+" "+b.why)
        const words=b.ns.map(build), trees=b.vs.map(build)
        ns=words
        vs=trees
        block=b.block
        const expected=run(root,pair(q,image),stats(),2_000_000_000,cache)
        image=build(block.state)
        if(!expected || !equal(expected,image))throw Error("Core disagrees at "+j)
    }
    const trips=states.filter(t=>t.pc===(name==="sum"?16:21)).length
    const result=states.at(-1)!.values[values-2]
    console.log(name,"code",s.code,"world",s.rest[0],"globals",s.rest[3],"name comparisons",probes,"heap",s.rest[9],"callers",s.rest[10],
        "moves",states.length-1,"back edges",trips,"result",result)
    return {fuel:s.fuel,inputs,moves:states.length-1,result:word(result),trips}
}

export function melt(dir:string,vector:boolean) {
    const sessions=programs(dir,vector)
    const path=dir+"/step.nf"
    const {root}=loadCode(path)
    const names:Name[]=vector?["vector"]:["f","sum","tuple"]
    const count=Number(/^builtins-COUNT = (\d+)$/m.exec(read(dir+"/Rattle/src/types/types.antt"))![1])
    return names.map(name=>{
        const pattern=representative(dir,name)
        const {q,initial,values}=pattern
        const stop=(v:V)=>finished(v) || field(v.b.a,1).n===BigInt(values)
        // A vector's iterator advances modulo 2^64. Keep its known
        // indices concrete so each load has a fixed offset.
        const graph=compile(root,q,initial,Infinity,-1,stop,name!=="vector")
        const file=dir+"/graphs/open-"+name+".wire"
        const {data,sizes}=wire(path,root,q,graph)
        write(file,data)
        check(file)
        console.log("open",name,sizes.blocks,"blocks",sizes.certificate,"certificate bytes, verdict 1")
        const samples=sessions.map(({name:id,trace})=>{
            console.log(id)
            return replay(root,name,pattern,graph,trace,count)
        })
        return {name,q,graph,samples}
    })
}
if(import.meta.main) melt(resolve(process.argv[2]),process.argv.includes("--vector"))
