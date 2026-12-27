// Quote a small first-order language of normal forms. Unknown input and
// output shapes are errors. The final check compares against move again.
import { type Method } from "./lower"

export type Cell = {term: string, code: string, positive?: string}
export type Row = {pc: number, cells: Cell[]}
export type Arm = {before: Row, after: Row}
export const fork = (a: string, b: string) => `(fork ${a} ${b})`
export const seq = (a: string, b: string) => `(seq ${a} ${b})`
const lit = (a: string | number) => `(lit ${a})`
const op = (name: string, a: string, b: string) => seq(fork(a,b), "(prim "+name+")")
const at = (width: number, i: number) => seq("right","(access "+(width-i)+")")

// Separate tuple fields and list elements only at this depth.
export function split(s: string, sep: string): string[] {
    let depth = 0, start = 0
    const parts: string[] = []
    for (let i=0; i<s.length; i++) {
        if (s[i] === "(") depth++
        if (s[i] === ")" && --depth < 0) throw Error("Unexpected close")
        if (!depth && s.startsWith(sep,i)) {
            parts.push(s.slice(start,i))
            i += sep.length-1
            start = i+1
        }
    }
    if (depth) throw Error("Unclosed parentheses")
    return [...parts, s.slice(start)]
}
export function tuple(s: string, count: number) {
    const fields = split(s.slice(1,-1),", ")
    if (!s.startsWith("(") || !s.endsWith(")") || fields.length !== count) throw Error("Expected tuple " + s)
    return fields
}
export function items(s: string) {
    const xs = split(s," ∷ ")
    if (xs.pop() !== "[]") throw Error("Expected list " + s)
    return xs
}

// The numeric shortcut has a nine-case proof in Slice. Match it against
// AnTT's own normal form of signed.less 0 n in the same environment.
function positive(x: string) {
    const a = op("cmpN",lit("9223372036854775808"),x), b = op("cmpN",lit(1),x)
    return op("mulN", op("subN",lit(1),op("subN",lit(2),a)),op("minN",lit(1),op("subN",lit(2),b)))
}
export function quote(m: Method, form: string, words: string[]): Arm[][] {
    const width = m.slots + m.code.length
    const [keys, raw] = tuple(form.slice(form.indexOf(". ")+2),2)
    const flags = new Map(items(keys).map((key,i) => [key,words[i]]))
    const value = (n: string) => seq(at(width,Number(n.slice(1))),"right")
    function nat(s: string): Cell {
        if (/^\d+$/.test(s)) return {term:s, code:lit(s)}
        if (/^n\d+$/.test(s)) return {term:s, code:value(s)}
        const [head,a,b,...rest] = split(s.slice(1,-1)," ")
        const name = head === "Prim.Native.Nat.◌+◌" ? "addN" : head === "Prim.Native.Nat.◌%◌" ? "modN" : undefined
        if (!name || !s.startsWith("(") || !s.endsWith(")") || rest.length) throw Error("Unsupported arithmetic "+s)
        const l = nat(a), r = nat(b)
        return {term:`(${l.term} ${name === "addN" ? "+" : "%"} ${r.term})`, code:op(name,l.code,r.code)}
    }
    function cell(s: string): Cell {
        if (s === "none") return {term:"blank",code:lit(0)}
        if (/^z\d+$/.test(s)) return {term:s,code:at(width,Number(s.slice(1)))}
        const fn = /^some \(function (\d+) \((\d+) ∷ \[\]\)\)$/.exec(s)
        if (fn) return {term:`(named ${fn[1]} ${fn[2]})`,code:fork(lit(3),fork(lit(fn[1]),lit(fn[2])))}
        if (s.startsWith("some (int ") && s.endsWith(")")) {
            const n = nat(s.slice(10,-1))
            return {term:"(word "+n.term+")",code:fork(lit(1),n.code)}
        }
        const flag = /^some \(bool (true|false)\)$/.exec(s)
        if (flag) return {term:`(flag ${flag[1]})`,code:fork(lit(2),lit(flag[1] === "true" ? 1 : 0))}
        const n = flags.get(s)
        if (n) return {term:`(flag (signed.less 0 ${n}))`,code:fork(lit(2),positive(value(n))),positive:n}
        throw Error("Unsupported cell " + s)
    }
    function row(text: string, input: boolean) {
        const [pc,f,xs] = tuple(text,3)
        const cells = items(xs).map(cell)
        if (!/^\d+$/.test(pc) || Number(pc)>m.code.length || (input && pc === "0") ||
            f !== (input ? "suc f" : pc === "0" ? "0" : "f") || cells.length !== width + Number(pc === "0"))
            throw Error("Unsupported row " + text)
        return {pc:Number(pc),cells}
    }
    const arms = m.code.map((): Arm[] => [])
    for (const pair of items(raw)) {
        const [x,y] = tuple(pair,2)
        const before = row(x,true), after = row(y,false)
        arms[before.pc-1].push({before,after})
    }
    return arms
}

// Preserve the longest unchanged prefix. Accesses refer to the incoming
// frame even while the output is being rebuilt.
function body({before,after}: Arm) {
    const width = before.cells.length
    let store = seq("right","left"), changed = width
    for (let i=0; i<width; i++) {
        if (before.cells[i].term !== after.cells[i].term) { changed = i; break }
    }
    for (let i=changed; i<width; i++) store = seq(store,"left")
    for (let i=changed; i<width; i++) store = fork(store,after.cells[i].code)
    const tag = after.pc === 0 ? fork(lit(1),after.cells[width].code) : "left"
    return fork(tag,fork(store,lit(after.pc)))
}

export function table(groups: Arm[][]) {
    const outside = "ident"
    const rows = groups.map(arms => {
        if (arms.length === 1) return body(arms[0])
        if (arms.length !== 2) throw Error("Missing row or unsupported branch")
        const [no,yes] = arms
        const a = no.before.cells, b = yes.before.cells
        const i = a.findIndex((x,i) => x.term !== b[i].term)
        if (i<0 || a[i].term !== "(flag false)" || b[i].term !== "(flag true)" ||
            a.some((x,j) => i!==j && x.term !== b[j].term)) throw Error("Unsupported guard")
        const test = seq(at(a.length,i),"right")
        return seq(fork(test,"ident"), `(split ${body(no)} ${seq("right",body(yes))})`)
    })
    const cases = [outside,...rows].reduceRight((rest,x) => `(split ${x} ${rest})`,outside)
    return seq(fork(seq("right","right"),"ident"),cases)
}
