// Use the whole quoted move. The four methods differ only in quiet
// data and the starting frame. No statement rows enter this compiler.
import { resolve } from "node:path"
import { compile, isReg, parameter, type Body } from "./emit"
import { wire } from "./wire"
import { type Code, type V, Kind, calc, zero, one, pair, num, field, cons, nil, equal, loadCode } from "../melt/values"
import { run, stats } from "../melt/counter"
import { read, write } from "./stage"
import { loadData } from "../melt/values"
import { scenarios, entryFile, type MethodName } from "./entry"

// The step interface takes (quiet, Moved). quiet holds
// (limit, (top, bodies)). A stop, a pending request and a nonempty
// trace all preserve the previous Moved, for every future turn.
export function wrap(source: string) {
    const entry = source.trimEnd().split("\n").at(-1)!.split(" = ")[0]
    const fld = (x: string, i: number): string =>
        i ? fld("(seq "+x+" right)",i-1) : "(seq "+x+" left)"
    const guard = (t: string, yes: string) =>
        "(seq (fork (seq "+t+" left) ident) (split "+yes+" (seq right right)))"
    const trace = fld(fld(fld("state",3),1),1)
    return source + `limit = seq left left
top = seq (seq left right) left
bodies = seq (seq left right) right
state = ${fld("(seq right right)",0)}
go = applied (applied (applied (applied ${entry} limit) top) bodies) state
step = ${guard("right",guard(fld("state",5),guard(trace,"go")))}
`
}

function fixture(dir: string, name: string) {
    const file = dir+"/graphs/fixture.core"
    const key = JSON.parse(read(dir+"/inputs.json"))[name+"Case0"]
    if (!key) throw Error("Missing case "+name)
    write(file, read(dir+"/inputs.core")+"answer = "+key+"\n")
    const answer = run(loadCode(file).root, zero)
    if (!answer) throw Error("No answer for "+name)
    return answer
}

export const product = (...xs: V[]) => xs.reduceRight((b, a) => pair(a, b), zero)
export const some = (v: V) => pair(one, product(v))
export const int = (n: V) => pair(zero, product(n))
export const going = (s: V) => pair(zero,product(s))
const quiet = (input: V) => pair(one,pair(field(input,0),some(field(input,3))))
export function put(t: V, index: number, v: V): V {
    if (t.k !== Kind.Pair) throw Error("Expected a field")
    return index ? pair(t.a, put(t.b, index-1, v)) : pair(v, t.b)
}

// tuple (of_list [int x, int y, int z]). Keep the constructor numbers
// of the mutual family from the original three-element tuple.
export function triple(v: V, words: V[]) {
    function replace(t: V, i: number): V {
        if (i === words.length) return t
        return pair(t.a, product(int(words[i]), replace(field(t.b,1), i+1)))
    }
    const value = v.b.a
    return pair(value.a, product(replace(value.b.a,0)))
}

function start(inputs:V,name:MethodName) {
    const names=Object.keys(scenarios), i=names.indexOf(name)
    for(let j=0;j<i;j++)inputs=inputs.b
    const data=i===names.length-1?inputs:inputs.a
    const s=data.b.b.a, m=field(s,3), frame=field(m,0)
    const slots=field(frame,0), args=slots.b.b
    const words=Array.from({length:name==="tuple"?3:1},(_,j)=>parameter(j+1))
    const x=name==="tuple"?triple(args.b.a,words):int(words[0])
    const sl=cons(slots.b.a,cons(some(x),args.b.b))
    const state=put(put(s,2,parameter(0)),3,put(m,0,put(frame,0,sl)))
    return {quiet:data.a,initial:going(state)}
}

export function finished(v: V) {
    return v.a.n === 1n || field(v.b.a,5).a.n !== 0n || field(field(field(v.b.a,3),1),1).a.n !== 0n
}
function count(body: Body, totals: Record<string, number>) {
    const k = body.tag === "line" ? body.line.tag : body.tag === "leave" ? body.why : body.tag
    totals[k] = (totals[k] ?? 0) + 1
    if (body.tag === "line") count(body.rest,totals)
    if (body.tag === "down") { count(body.yes,totals); count(body.no,totals) }
}

// The request may be raised, but the listener owns service. Check an
// actual request boundary, a stop and a nonempty output buffer.
function guards(root: Code, f: V, ask: V) {
    function expect(input: V, before: V, after: V) {
        const got = run(root,pair(quiet(input),before))
        if (!got || !equal(got,after)) throw Error("Guarded move disagrees")
    }
    for (const input of [f,ask]) {
        const answer = field(input,2).b.a
        expect(input,going(field(input,1)),answer)
        if (!finished(answer)) throw Error("Missing boundary")
        expect(input,answer,answer)
    }
    const s = field(ask,1), m = field(s,3)
    // Stream.stdout is the nullary constructor with tag zero.
    const event = pair(zero,product(nil,cons(num(120),nil)))
    const process = put(field(m,1),1,cons(event,nil))
    const writing = going(put(s,3,put(m,1,process)))
    expect(ask,writing,writing)
    console.log("Guarded request, exhaustion and buffered output checked")
}

// Acceptance by itself allows leaving at entry. Confirm the graphs
// make every move for these witnesses, through the actual return.
// Only natural registers occur in this experiment.
const examples: Record<string, [number, bigint[], number, bigint][]> = {
    f: [[4,[41n],4,42n],[9,[(1n<<64n)-1n],4,0n]],
    sum: [[100,[5n],78,15n],[10,[1n<<63n],8,0n]],
    call: [[7,[41n],8,42n]],
    tuple: [[59,[1n,2n,3n],59,6n],[60,[(1n<<64n)-1n,0n,2n],59,1n]],
    loaded: [[99998,[41n],5,42n]],
}
function replay(root: Code, name: string, q: V, graph: ReturnType<typeof compile>) {
    let seen = 0
    const cache = new Map()
    for (const [fuel,args,moves,result] of examples[name]) {
        let ns = [num(fuel),...args.map(num)], block = graph.blocks[0]
        function build(v: V): V {
            if (!v.open) return v
            if (isReg(v) && v.natural) return ns[v.i]
            if (v.k !== Kind.Pair) throw Error("Unexpected open term")
            return pair(build(v.a),build(v.b))
        }
        let state = build(block.state)
        for (let j = 0; j < moves; j++) {
            let b = block.body
            while (b.tag === "line" || b.tag === "down") {
                if (b.tag === "down") {
                    const n = ns[b.from].n
                    if (n) ns[b.to] = num(n-1n)
                    b = n ? b.no : b.yes
                } else {
                    const l = b.line
                    if (l.tag !== "arith") throw Error("Unexpected register operation")
                    ns[l.to] = num(calc(l.op,build(l.a).n,build(l.b).n))
                    b = b.rest
                }
            }
            if (b.tag !== "jump" || b.vs.length) throw Error(name+" left at move "+j)
            ns = b.ns.map(build)
            block = b.block
            const expected = run(root,pair(q,state),stats(),2_000_000_000,cache)
            state = build(block.state)
            if (!expected || !equal(expected,state)) throw Error(name+" disagrees with Core at move "+j)
            seen++
        }
        const answer = pair(zero,product(pair(zero,product(int(num(result))))))
        if (state.a.n !== 1n || !equal(state.b.a,answer) || block.body.tag !== "leave")
            throw Error(name+" did not return "+result)
    }
    return seen
}

const bench = resolve(import.meta.dir,"../../../../bazel-bin/docs/frontier/rfc02/melt-proof/checker/bench/bench")
export function check(path: string) {
    const start = performance.now()
    const r = Bun.spawnSync(["timeout","595",bench],{stdin:Bun.file(path),stderr:"inherit"})
    if (!r.success || r.stdout.toString() !== "1\n") throw Error("Checker did not accept "+path+" (status "+r.exitCode+")")
    return (performance.now()-start)/1000
}

export function graphs(dir: string, names = Object.keys(examples)) {
    const out = dir+"/graphs"
    const path = dir+"/step.nf"
    const {root, size} = loadCode(path)
    console.log(size, "shared nodes including argument projections and listener guards")
    const inputs = loadData(dir+"/inputs.nf")
    const f = fixture(dir,"f")
    guards(root,f,fixture(dir,"ask"))
    for (const name of names) {
        if (!Object.hasOwn(examples,name)) throw Error("Unexpected method "+name)
        const { quiet, initial } = start(inputs,name as MethodName)
        const begin = performance.now()
        const result = compile(root, quiet, initial, Infinity, -1, finished)
        const seconds = (performance.now()-begin)/1000
        const totals: Record<string, number> = {}
        for (const b of result.blocks) count(b.body,totals)
        const { data, sizes } = wire(path, root, quiet, result)
        const file = out+"/"+name+".wire"
        write(file, data)
        const checkSeconds = check(file)
        const moves = replay(root,name,quiet,result)
        const [fuel,args,n,answer] = examples[name][0]
        entryFile(dir,name as MethodName,quiet,result,[BigInt(fuel),...args],n,answer)
        console.log(JSON.stringify({name, seconds, visits: result.visits(), tickets: result.tickets.length, ...sizes,
            totals, verdict:1, checkSeconds, moves}))
    }
}

if (import.meta.main) graphs(resolve(process.argv[2]),process.argv.length > 3 ? process.argv.slice(3) : undefined)
