// Infer the input types that must survive each edge. A requirement on an
// unchanged cell propagates backwards, including across the loop jump.
// The generated Advance proof checks every proposed successor constructor.
import { list, type Method } from "./lower"
import { type Arm } from "./quote"
import { index, read, write, antt } from "./stage"

function shape(cell: string) {
    if (cell.startsWith("z")) return "Cell"
    if (cell.startsWith("(word ")) return "ℕ"
    if (cell.startsWith("(flag ")) return "Bool"
    if (cell.startsWith("(named ")) return cell
    throw Error("Unsupported input " + cell)
}
function infer(groups: Arm[][]) {
    const types = groups.map(g => g[0].before.cells.map(c => shape(c.term)))
    let changed = true
    while (changed) {
        changed = false
        for (const {before,after} of groups.flat()) {
            if (!after.pc) continue
            types[after.pc-1].forEach((t,i) => {
                const term = after.cells[i].term
                if (t === "Cell" || !term.startsWith("z")) return
                const j = Number(term.slice(1)), row = types[before.pc-1]
                if (row[j] === t) return
                if (row[j] !== "Cell") throw Error("Conflicting operands")
                row[j] = t
                changed = true
            })
        }
    }
    return types
}
const variable = (t:string) => !t.startsWith("(")
const arg = (t:string,i:number) => t==="ℕ" ? "n"+i : t==="Bool" ? "b"+i : "z"+i
function cells(types:string[]) {
    return types.map((t,i) => t==="ℕ" ? "(word n"+i+")" : t==="Bool" ? "(flag b"+i+")" : variable(t) ? arg(t,i) : t)
}
function pattern(pc:number, types:string[], values:string[]) {
    return "(at"+pc+" "+types.flatMap((t,i) => {
        if (t==="Cell") return [values[i]]
        if (shape(values[i]) !== t) throw Error("Unsupported edge into pc "+pc)
        return variable(t) ? [values[i].slice(6,-1)] : []
    }).join(" ")+")"
}

export function link(dir: string, m: Method, mod: string, groups: Arm[][]) {
    const types = infer(groups)
    const constructors = types.map((ts,i) => "  at"+(i+1)+" : "+[...ts.filter(variable),"Point"].join(" → "))
    const views = types.map((ts,i) => {
        const frame = cells(ts)
        return `view ${pattern(i+1,ts,frame)} = record { index = ${i}; sl = ${list(frame.slice(0,m.slots))}; vs = ${list(frame.slice(m.slots))} }`
    })
    const decode = types.map((ts,i) => {
        const frame = cells(ts), pat = pattern(i+1,ts,frame)
        return `inverse c cs ${pat} f = roundtrip c ${m.name} cs ${m.slots} ${i+1} f ${list(frame.slice(0,m.slots))} ${list(frame.slice(m.slots))} refl refl`
    })
    const proofs = groups.flatMap(g => g.map(({before,after},j) => {
        const pc = before.pc, ts = types[pc-1], input = cells(ts)
        const args = before.cells.flatMap(({term},i) => {
            if (term.startsWith("(flag ")) input[i] = term
            if (term.startsWith("z")) return [input[i]]
            if (term.startsWith("(word ")) return [arg(ts[i],i)]
            return []
        })
        const out = after.cells.map(({term}) => term.replace(/z(\d+)/g,(_,k) => input[+k]))
        const which = g.length === 1 ? "" : j ? "True" : "False"
        const row = `M.row${pc}${which} c ${after.pc ? "cs " : ""}f ${args.join(" ")}`
        const answer = after.pc ?
            `inl (${pattern(after.pc,types[after.pc-1],out)}, h.0, h.1)` :
            `inr (pair (num 1) (put ${out.at(-1)}), store ${list(out.slice(0,m.slots))} ${list(out.slice(m.slots,-1))}, h.1)`
        return `advance c cs ${pattern(pc,ts,input)} f =\n  let h = ${row} in\n  ${answer}`
    }))
    const first = types[0].map((_,i) => i === 0 ? `(named (Context.decl c) ${m.name})` : i === 1 ? "(word x)" : "blank")
    const text = `-- Typed states for every reachable pc, including both sides of a branch.
from Prim.Native.Nat use ℕ, ◌+◌, ◌%◌, ◌≤◌, ◌-◌
from std.Bool use Bool, false, true
from std.List use List, [], ◌∷◌
from std.Logic use inl, inr
from std.Option use some
from std.Path use ◌≡◌, refl
from Rattle.eval.specs.EvalIr use Suspended, s_listen
from sample.Listener use resume
use Rattle.base.specs.Int64 as signed
from machine.Core use num, pair
from melted.Tree use Regs, nth
from melted.Residual use Stop, exec
from melted.Theorem use compiled
from sample.Prefix use Advance, Layout, live, Reached, prefix, restore, image
from sample.Decode use decode, roundtrip
from sample.Slice use Context, Cell, flag, word, named, blank, put, store
from sample.Replay use entry
use sample.${mod} as M
use sample.${mod}Graph as G

pub data Point : Type 0 where
${constructors.join("\n")}

abbrev pub view : Point → Layout
${views.join("\n")}

pub advance : (c : Context) (cs : List Suspended) (p : Point) (f : ℕ) →
    Advance c M.method ${m.name} cs M.dispatch Point view p f
${proofs.join("\n")}

pub inverse : (c : Context) (cs : List Suspended) (p : Point) (f : ℕ) →
    decode c ${m.name} cs ${m.slots} (image (view p) f) ≡ restore c ${m.name} cs (view p) f
${decode.join("\n")}

abbrev pub start : Context → ℕ → Point
start c x = ${pattern(1,types[0],first)}

pub starts : (c : Context) (x f : ℕ) →
    restore c ${m.name} [] (view (start c x)) f ≡ entry c M.method ${m.name} x f
unfolding native.List.replicate
starts c x f = refl

abbrev registers : Context → ℕ → ℕ → Regs
registers c x f = record { n = nth 0 [ f, c.decl, x ]; v = λ i. num 0 }

abbrev pub result : Context → ℕ → ℕ → ℕ → ℕ → Stop
result c x f g n = exec G.program g n G.block·0 (registers c x f)

-- Check for a running result. A repeating driver must reject a zero count.
pub exact : (c : Context) (cs : List Suspended) (x f g n : ℕ) →
    let z = result c x f g n in live z.state ≡ true →
    (z.moves ≤ n) × Reached c M.method ${m.name} cs (decode c ${m.name} cs ${m.slots}) (view (start c x)) f z.moves z.state
exact c cs x f g n l =
  let h = compiled M.step (num 0) G.program G.checked 0 G.block·0 refl (registers c x f) tt g n in
  let z = result c x f g n in
  (h.0, prefix c M.method ${m.name} cs M.dispatch Point view (decode c ${m.name} cs ${m.slots}) (inverse c cs) (advance c cs)
    z.moves (start c x) f z.state h.1 l)

pub sameListener : (c : Context) (cs : List Suspended) (x f g n : ℕ) →
    let z = result c x f g n in live z.state ≡ true →
    s_listen (n - z.moves) c.limit c.top (some [ M.method ]) (decode c ${m.name} cs ${m.slots} z.state) ≡
    s_listen n c.limit c.top (some [ M.method ]) (restore c ${m.name} cs (view (start c x)) f)
sameListener c cs x f g n l =
  let z = result c x f g n in
  let h = exact c cs x f g n l in
  resume c.limit c.top (some [ M.method ]) z.moves n
    (restore c ${m.name} cs (view (start c x)) f) (decode c ${m.name} cs ${m.slots} z.state) h.0 h.1
`
    const path = "src/"+mod+"Link.antt"
    write(dir+"/"+path,text)
    index(dir)
    antt(dir,"check",path)
    console.log(mod, "prefix checked")
}

export function foundation(dir: string) {
    for (const name of ["Listener","Prefix","Replay","Decode"])
        write(dir+"/src/"+name+".antt",read(import.meta.dir+"/"+name+".antt"))
    index(dir)
}
