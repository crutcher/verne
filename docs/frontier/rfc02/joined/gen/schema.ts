// The two interpreters start from the same standalone print. Preserve its
// field and constructor order, including the tags shared by the five sorts.
import {type T, arr, bool, family, head, j, list, nat, option, show} from "../../same-state/gen/core"
import {cases, input, state} from "../../all-by-script/driver/wire"
import {base} from "../../all-by-script/gen/data"
export {cases, input, state}
export const ref = j("State.Ref"), foreign = j("Names.Foreign")
export const stem = (d:string) => base(d).slice(1)
export const compact = (d:string) => [list,option,ref,foreign,"×"].includes(d)
export function tag(d:string, i:number) {
    const n = family.indexOf(d)
    return i + (n < 0 ? 0 : family.slice(0,n).reduce((sum,t) => sum + cases(t).length,0))
}
export function enc(t:T):string {
    if (t === nat) return "encNat"
    if (t === bool) return "encBool"
    const [d,...ts] = arr(t)
    if (!ts.length) return "enc" + stem(head(t))
    if (d === "×" && ts.length !== 2) throw Error(show(t))
    return "(" + [d === list ? "encList" : d === option ? "encOption" : "encBoth", ...ts.map(enc)].join(" ") + ")"
}

export const types = new Map<string,T>()
function collect(t:T) {
    if (types.has(show(t))) return
    types.set(show(t),t)
    if (t !== nat && t !== bool) for (const c of cases(t)) c.fields.forEach(collect)
}
collect(state)
collect(input)

// Visit children first. The only nontrivial mutual family in State is
// Ty/Var/Val/Place/Vals. Ref and List are each recursive on their own.
export const groups:string[][] = []
const seen = new Set<string>([nat,bool])
function visit(t:T) {
    if (typeof t !== "string") return t.slice(1).forEach(visit)
    if (seen.has(t)) return
    const ds = family.includes(t) ? family : [t]
    ds.forEach(d => seen.add(d))
    for (const d of ds) for (const c of cases(d)) c.fields.forEach(visit)
    groups.push(ds)
}
visit(state)
visit(input)
