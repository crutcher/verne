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
export function infer(groups: Arm[][]) {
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
export function cells(types:string[]) {
    return types.map((t,i) => t==="ℕ" ? "(word n"+i+")" : t==="Bool" ? "(flag b"+i+")" : variable(t) ? arg(t,i) : t)
}
export function pattern(pc:number, types:string[], values:string[]) {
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
from std.Option use some, none
from std.Path use ◌≡◌, refl, sym, subst
from Rattle.ir.specs use CodeInfo
from Rattle.eval.specs.EvalIr use Pending, Suspended, State, s_listen_with
from Rattle.eval.specs.Foreign use Answer
from Rattle.eval.specs.Lemmas.Machine.Budget use Row, Silent, Sound, listen
from Rattle.eval.specs.Lemmas.Machine.BudgetProof use budget, silent-prefix
use sample.Listener as L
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
    let z = result c x f g n in live z.state ≡ true → (S : Type 0) (fa : Answer S) (s : S) →
    s_listen_with fa n c.limit c.top (some [ M.method ]) (restore c ${m.name} cs (view (start c x)) f) s ≡
    s_listen_with fa (n - z.moves) c.limit c.top (some [ M.method ]) (decode c ${m.name} cs ${m.slots} z.state) s
sameListener c cs x f g n l S fa s =
  let z = result c x f g n in
  let h = exact c cs x f g n l in
  silent-prefix c.limit c.top (some [ M.method ]) fa z.moves n
    (restore c ${m.name} cs (view (start c x)) f) (decode c ${m.name} cs ${m.slots} z.state) s h.0 h.1

-- Run the graph only on a recognised entry. g bounds graph work.
-- n caps the proposed hit. Budget.fits may still reject it.
mod _ (lim : ℕ) (ci : CodeInfo) (g n : ℕ) where
  abbrev pub offer : (st : State) → L.Offer lim ci (some [ M.method ]) st
  offer st = L.bind (L.matchEntry lim ci ${m.name} ${m.slots-2} ${m.code.length} st) (λ a.
    let c = L.context lim ci st a.0 in
    let z = result c a.1 st.fuel g n in
    let t = decode c ${m.name} st.callers ${m.slots} z.state in
    L.bind (L.holds (live z.state)) (λ l.
      some (z.moves, t, subst (λ u. Silent lim ci (some [ M.method ]) z.moves u t) (sym a.2)
        (exact c st.callers a.1 st.fuel g n l).1)))

  abbrev pub shortcut : Row
  shortcut = L.row lim ci (some [ M.method ]) offer

  pub pendingMiss : (st : State) (p : Pending) → shortcut (record st { pending = some p }) ≡ none
  pendingMiss st p = refl

  pub sound : Sound lim ci (some [ M.method ]) shortcut
  sound = L.sound lim ci (some [ M.method ]) offer

  pub repeated : (S : Type 0) (fa : Answer S) (turns : ℕ) (st : State) (s : S) →
      listen lim ci (some [ M.method ]) shortcut fa turns st s ≡
      s_listen_with fa turns lim ci (some [ M.method ]) st s
  repeated = budget lim ci (some [ M.method ]) shortcut sound
`
    const path = "src/"+mod+"Link.antt"
    write(dir+"/"+path,text)
    index(dir)
    antt(dir,"check",path)
    console.log(mod, "prefix and Budget.Sound checked")
}

export function foundation(dir: string) {
    for (const name of ["Listener","Prefix","Replay","Decode"])
        write(dir+"/src/"+name+".antt",read(import.meta.dir+"/"+name+".antt"))
    index(dir)
}
