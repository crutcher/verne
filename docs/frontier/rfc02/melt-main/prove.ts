// Produce two equations per arm. The same cells describe both the exact
// machine state and its Core image. The generator is outside the proofs.
import { antt, index, write } from "./stage"
import { project, inspect } from "./inspect"
import { list, lower, type Method } from "./lower"
import { quote, table, type Arm } from "./quote"

const imports = `from Prim.Native.Nat use ℕ, suc, ◌+◌, ◌%◌
from std.Bool use false, true
from std.Option use some
from std.List use List, [], ◌∷◌, map
from std.Path use ◌≡◌, refl, ap
from Rattle.base.specs use int, ok
use Rattle.base.specs.Int64 as signed
use Rattle.ir.specs as ir
use Rattle.eval.specs.EvalIr as ev
from machine.Core use Code, go, run, lit, left, right, fork, access, ident, prim, split, seq, pair, num
from ops use addN, modN, cmpN, subN, minN, mulN
from sample.Slice use Context, state, move, asValue, tree, store, put, ending, Cell, flag, word, named, blank, guard, fire, positive
`

function lemma(m: Method, {before,after}: Arm, suffix: string) {
    const row = "row" + before.pc + suffix, width = before.cells.length
    const callers = after.pc ? "cs" : "[]"
    const args = before.cells.flatMap(c => c.term.match(/[zn]\d+/g) ?? [])
    const params = args.map(x => `(${x} : ${x.startsWith("n") ? "ℕ" : "Cell"})`).join(" ")
    const sl = (xs: string[]) => list(xs.slice(0,m.slots))
    const vs = (xs: string[]) => list(xs.slice(m.slots,width))
    const input = before.cells.map(c => c.term), output = after.cells.map(c => c.term)
    const frame = (a: string[]) => `(map asValue ${sl(a)}) (map asValue ${vs(a)})`
    const start = `state c ${m.name} ${callers} ${before.pc} (suc f) ${frame(input)}`
    const end = `state c ${m.name} ${callers} ${after.pc} f ${frame(output)}`
    const ret = output[width]
    if (!after.pc && !ret.startsWith("(word ")) throw Error("Only word returns")
    const actual = after.pc ? `ev.going (${end})` : `ev.stopped (ev.finished (ok (int ${ret.slice(6,-1)}))) (${end}).m`
    const target = after.pc ? `tree ${after.pc} f` : `ending (pair (num 1) (put ${ret}))`
    let proof = "refl"
    const test = after.cells.find(c => c.positive)
    if (test) {
        let store = "(num 0)"
        for (const c of after.cells) store = `(pair ${store} ${c === test ? "(pair (num 2) (num bit))" : "(put "+c.term+")"})`
        proof = `(ap (λ bit. some (pair (num f) (pair ${store} (num ${after.pc})))) (positive ${test.positive}))`
    }
    return `
pub ${row} : (c : Context) ${after.pc ? "(cs : List ev.Suspended) " : ""}(f : ℕ) ${params} →
    (move c method (${start}) ≡ ${actual}) ×
    (run 520 (go step (pair (num 0) (tree ${before.pc} (suc f) ${sl(input)} ${vs(input)}))) [] ≡
      some (${target} ${sl(output)} ${vs(output)}))
${m.code[before.pc-1].term.startsWith("ir.call ") ? "unfolding Rattle.eval.specs.Ops.op_of Rattle.eval.specs.Builtins.call Rattle.eval.specs.Builtins.printed_raw Rattle.eval.specs.NamedTuples.call_full Rattle.eval.specs.NamedTuples.printed\n" : m.code[before.pc-1].global ? "unfolding Rattle.eval.specs.BaseNames.is_base_export Rattle.eval.specs.Ops.op_of\n" : ""}${row} c ${after.pc ? "cs " : ""}f ${args.join(" ")} = (refl, fire dispatch (pair (store ${sl(input)} ${vs(input)}) (num ${before.pc})) f _ ${proof})
`
}

export function prove(dir: string, m: Method) {
    write(dir+"/"+m.id+".ir",m.display)
    const {form,words} = inspect(dir,m)
    const groups = quote(m,form,words)
    const proofs = groups.flatMap(arms => arms.map((a,i) => lemma(m,a,i ? "True" : arms.length>1 ? "False" : "")))
    const source = [imports,m.definition,"abbrev pub dispatch : Code\ndispatch = " + table(groups),
        "abbrev pub step : Code\nstep = guard dispatch", ...proofs].join("\n\n")
    const mod = m.id === "f" ? "Increment" : "Sum"
    write(dir+"/src/"+mod+".antt",source)
    index(dir)
    antt(dir,"check","src")
    const path = dir+"/"+m.id+".core"
    write(path, antt(dir,"nf","--shared","--whole","src/"+mod+".antt","step")+"\n")
    console.log(mod, proofs.length, "arms checked")
    return {path,mod,groups}
}

if (import.meta.main) {
    const dir = project()
    for (const file of ["f","sum"]) prove(dir,lower(file))
}
