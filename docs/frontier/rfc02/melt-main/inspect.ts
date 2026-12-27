// Ask the checker for entire rows at once. The probe leaves an independent
// variable in every unread cell, including stale results on a loop back edge.
import { antt, index, read, stage, write } from "./stage"
import { list, lower, type Method } from "./lower"

export const header = `from Prim.Native.Nat use ℕ, suc
from std.Bool use false, true
from std.Option use Option, some, none
from std.List use List, [], ◌∷◌, ◌++◌
from Rattle.base.specs use Value, int, bool, function, ok
use Rattle.base.specs.Int64 as signed
use Rattle.ir.specs as ir
use Rattle.eval.specs.EvalIr as ev
from sample.Slice use Context, state, move, proc`

// Only the data needed to propose an output. The proof later compares
// Moved itself, including the fields omitted here. A throw is refused.
const preview = `
abbrev globalCell : Context → ℕ → ℕ → Option Value
globalCell c name x = elim (ev.read_global [ x ] (proc c name)) [ ok v ↦ some v | _ ↦ none ]

abbrev cells : ev.Machine → List (Option Value)
cells m = m.frame.slots ++ m.frame.values

abbrev Row : Type 0
Row = ℕ × ℕ × List (Option Value)

abbrev show : ev.Moved → Row
show (ev.going s) = (s.pc, s.fuel, cells s.m)
show (ev.stopped (ev.finished (ok v)) m) = (0, 0, cells m ++ [ some v ])
show _ = (0, 0, [])
`

export function inspect(dir: string, m: Method) {
    const indices = Array.from({length:m.slots + m.code.length}, (_, i) => i)
    const rows: string[] = [], words = new Set<string>(), unknown = new Set<string>()
    for (const [pc, instr] of m.code.entries()) {
        for (const truth of instr.branch === undefined ? [""] : ["false","true"]) {
            const args = indices.map(i => {
                if (!instr.reads.includes(i)) {
                    unknown.add("z"+i)
                    return "z"+i
                }
                if (i === instr.branch) return "some (bool " + truth + ")"
                const name = m.code[i-m.slots]?.global
                if (name !== undefined) return "globalCell c "+m.name+" "+name
                words.add("n"+i)
                return "some (int n"+i+")"
            })
            const cs = instr.returns ? "[]" : "cs"
            rows.push(`let s = state c ${m.name} ${cs} ${pc+1} (suc f) ${list(args.slice(0,m.slots))} ${list(args.slice(m.slots))} in (show (ev.going s), show (move c method s))`)
        }
    }
    const body = `abbrev rows : Context → List ev.Suspended → ℕ → ${[...unknown].map(()=>"Option Value → ").join("")}${[...words].map(()=>"ℕ → ").join("")}List (Option Value) × List (Row × Row)
rows c cs f ${[...unknown,...words].join(" ")} = (
  ${list([...words].map(x => "some (bool (signed.less 0 " + x + "))"))},
  ${list(rows.map(x => "("+x+")"))})
`
    write(dir+"/src/Probe.antt", [header,m.definition,preview,body].join("\n\n"))
    index(dir)
    antt(dir,"check","src")
    const form = antt(dir,"nf","--whole","src/Probe.antt","rows")
    write(dir+"/"+m.id+".nf",form+"\n")
    return {form, words:[...words]}
}

export function project() {
    const dir = stage()
    write(dir+"/src/Slice.antt",read(import.meta.dir+"/Slice.antt"))
    console.log(dir)
    return dir
}
if (import.meta.main) {
    const dir = project()
    for (const file of ["f","sum"]) {
        const m = lower(file)
        write(dir+"/"+m.id+".ir",m.display)
        const {form} = inspect(dir,m)
        console.log(file,m.code.length,"statements,",form.length,"characters")
    }
}
