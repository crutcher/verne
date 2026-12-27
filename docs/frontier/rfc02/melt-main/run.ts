// Read the actual checked Code through the original table reader. Run
// the specialised graph and Core in lockstep, then return the graph's
// states to AnTT for comparison with the unprojected EvalIr.move.
import { loadCode, num, zero, pair, Kind, equal, type V } from "../melt/values"
import { run, stats } from "../melt/counter"
import { execute, parameter, specialise, start } from "../melt/specialise"
import { project } from "./inspect"
import { antt, index, read, write } from "./stage"
import { lower, list, type Method } from "./lower"
import { prove } from "./prove"
import { foundation, link } from "./link"
import { certify, input } from "./certify"

const dir = project(), sign = 1n << 63n, mask = 2n * sign - 1n
const examples: Record<string, [bigint, number][]> = {
    f: [[0n,0], [8n,3], [41n,4], [sign-1n,10], [mask,4]],
    sum: [[0n,0], [0n,8], [1n,22], [2n,35], [5n,100], [sign-1n,17], [sign,10], [mask,10]],
}
function natural(x: V) {
    if (x.k !== Kind.Num) throw Error("Expected natural")
    return x.n
}
function cell(x: V): string {
    if (x.k === Kind.Num && x.n === 0n) return "blank"
    if (x.k === Kind.Pair) {
        switch (natural(x.a)) {
            case 1n: return "(word " + natural(x.b) + ")"
            case 2n: if (natural(x.b) <= 1n) return x.b.n ? "(flag true)" : "(flag false)"
                break
            case 3n: return `(named ${natural(x.b.a)} ${natural(x.b.b)})`
        }
    }
    throw Error("Bad cell")
}
function unpack(m: Method, state: V) {
    const cells = []
    let st = state.b.a
    while (st.k === Kind.Pair) { cells.push(cell(st.b)); st = st.a }
    if (natural(st) !== 0n || cells.length !== m.slots+m.code.length) throw Error("Bad stack")
    return cells.reverse()
}

const cases = [`from sample.Prefix use live
from sample.Decode use decode
from std.Bool use false, true
from std.List use [], ◌∷◌, map
from std.Path use refl, ◌≡◌
from Rattle.base.specs use ok, int
use Rattle.eval.specs.EvalIr as ev
from sample.Slice use Context, state, asValue, blank, word, named, flag
from sample.Replay use Matches, entry
use sample.Increment
use sample.Sum
use sample.IncrementLink
use sample.SumLink`]
foundation(dir)
let total = 0, prefixes = 0
for (const file of ["f","sum"]) {
    const m = lower(file)
    const {path,mod,groups} = prove(dir,m)
    await certify(dir,m,{method:mod,path})
    link(dir,m,mod,groups)
    const {root,size} = loadCode(path)
    const graph = specialise(root,zero,input(m,parameter(true),parameter(true),parameter(true)))
    if (graph.reasons.length) throw Error("Residual stops " + graph.reasons.join(", "))
    console.log(file,size,"Core nodes,",graph.blocks,"blocks,",graph.instructions,"instructions")
    const hits = new Set<string>()
    for (const [j,[x,fuel]] of examples[file].entries()) {
        const decl = 500+j, method = mod + ".method", trace: string[] = [], t = stats()
        let state = input(m,num(decl),num(x),num(fuel))
        const cursor = start(graph,state)
        const running = [`entry c ${method} ${m.name} ${x} ${fuel}`]
        for (;;) {
            const pc = Number(natural(state.b.b))
            if (!pc || trace.length > fuel) throw Error("Expected a running state within fuel")
            // A row is a typed theorem. Check its input conditions for
            // each test. The separate replay below does not need them.
            const before = unpack(m,state)
            if (natural(state.a)) {
                const arm = groups[pc-1].findIndex(a => a.before.cells.every(({term},i) =>
                    term.startsWith("z") || (term.startsWith("(word n") ? before[i].startsWith("(word ") : before[i] === term)))
                if (arm < 0) throw Error("Outside proved domain at pc "+pc)
                hits.add(pc+"."+arm)
            }
            const result = execute(cursor,t), plain = run(root,pair(zero,state),stats(),520)
            if (!result || !plain || !equal(result,plain)) throw Error("Graph and Core disagree at pc "+pc)
            state = result
            const next = natural(state.b.b), cells = unpack(m,state)
            const slots = list(cells.slice(0,m.slots)), values = list(cells.slice(m.slots))
            const frame = `(map asValue ${slots}) (map asValue ${values})`
            if (next) {
                running.push(`state c ${m.name} [] ${next} ${natural(state.a)} ${frame}`)
                trace.push(`ev.going (${running.at(-1)})`)
                continue
            }
            let outcome: string
            if (equal(state.a,pair(zero,zero))) outcome = "ev.out_of_fuel"
            else {
                if (natural(state.a.a) !== 1n || natural(state.a.b.a) !== 1n) throw Error("Unexpected stop")
                outcome = `(ev.finished (ok (int ${natural(state.a.b.b)})))`
            }
            trace.push(`ev.stopped ${outcome} (state c ${m.name} [] 0 0 ${frame}).m`)
            console.log(file,String(x),"fuel",fuel,trace.length,"moves",outcome)
            break
        }
        total += trace.length
        const name = file + "Case" + j
        for (const n of new Set([0,1,Math.floor(trace.length/2),trace.length+2])) {
            const k = Math.min(n, trace.length-1)
            cases.push(`pub ${name}At${n} : (ctx : Context) →
    let c = record ctx { decl = ${decl} } in
    let z = ${mod}Link.result c ${x} ${fuel} ${trace.length+2} ${n} in
    (z.moves ≡ ${k}) × (live z.state ≡ true) × (decode c ${m.name} [] ${m.slots} z.state ≡ ${running[k]})
unfolding native.List.replicate
${name}At${n} ctx = (refl, refl, refl)`)
            prefixes++
        }
        cases.push(`pub ${name} : (ctx : Context) →
    let c = record ctx { decl = ${decl} } in
    Matches c ${method} (entry c ${method} ${m.name} ${x} ${fuel}) [
      ${trace.join(",\n      ")} ]
unfolding Rattle.eval.specs.Builtins.call Rattle.eval.specs.Builtins.printed_raw native.List.replicate
${name} ctx = ${trace.slice(1).reduce(t => "(refl, "+t+")","refl")}`)
    }
    if (hits.size !== groups.flat().length) throw Error("Missing arm coverage")
}
write(dir+"/src/Cases.antt",cases.join("\n\n")+"\n")
index(dir)
antt(dir,"check",...(process.argv.includes("--no-cache") ? ["--no-cache"] : []),"src")
console.log(read(dir+"/check.log").trim().split("\n").at(-1))
console.log(total,"moves and",prefixes,"certified graph prefixes checked in AnTT")
