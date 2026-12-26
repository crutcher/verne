// A State has a known type at each position. Use one word per Nat or
// constructor number. Products and records need no tag. Use the order
// in the standalone print, including for lists and options.
import type {Value} from "../../evaluator/answer"
import {type T, arr, data, head, j, list, nat, option, records, show, subst, un} from "../../same-state/gen/core"
import {ty} from "../../same-state/gen/types"

export const state = j("State.State"), input = j("State.Input"), ending = [option, j("State.Ending")]
type Case = {ctor: string, fields: T[], keys?: string[]}
const cache = new Map<string, Case[]>()

export function cases(t:T): Case[] {
    const key = show(t), before = cache.get(key)
    if (before) return before
    const d = head(t), fs = records.get(d), args = arr(t).slice(1)
    let cs: Case[]
    if (fs || d == "×") {
        const keys = fs ? fs.map(f => f.key) : args.map((_,i) => String(i))
        cs = [{ctor: "#record:" + keys.join(","), fields: fs ? fs.map(f => ty(f.ty)) : args, keys}]
    } else {
        const m = new Map([["A", t[1]]])
        cs = data.get(d)!.map(c => ({ctor: un(c.key), fields: c.fields.map(f => subst(ty(f), m))}))
    }
    cache.set(key, cs)
    return cs
}

export function encode(t:T, x:Value, words:bigint[]) {
    const stack: [T, Value][] = [[t,x]]
    while (stack.length) {
        const [a,v] = stack.pop()!
        if (a == nat) {
            if (typeof v != "string" || !/^\d+$/.test(v)) throw Error("Expected a natural")
            const n = BigInt(v)
            if (n >= 1n << 64n) throw Error("Natural exceeds u64: " + v)
            words.push(n)
            continue
        }
        if (typeof v == "string") throw Error("Unexpected natural at " + show(a))
        const cs = cases(a), i = cs.findIndex(c => c.ctor == v.ctor)
        const c = cs[i]
        if (!c || c.fields.length != v.args.length) throw Error("Bad " + v.ctor + " at " + show(a))
        if (!c.keys) words.push(BigInt(i))
        for (let k = c.fields.length - 1; k >= 0; --k) stack.push([c.fields[k]!, v.args[k]!])
    }
}

export function decode(t:T, words:string[]): Value {
    let at = 0
    function get(a:T): Value {
        if (a == nat) {
            const w = words[at++]
            if (!w || !/^\d+$/.test(w)) throw Error("Expected a natural")
            return w
        }
        if (head(a) == list) {
            const [nil,cons] = cases(a)
            const items: Value[] = []
            while (words[at] == "1") { ++at; items.push(get(a[1]!)) }
            if (words[at++] != "0") throw Error("Missing end of list")
            return items.reduceRight<Value>((tail,h) => ({ctor: cons!.ctor, args:[h,tail]}), {ctor:nil!.ctor,args:[]})
        }
        const cs = cases(a), c = cs[cs[0]!.keys ? 0 : Number(words[at++])]
        if (!c) throw Error("Missing constructor of " + show(a))
        return {ctor: c.ctor, args: c.fields.map(get)}
    }
    const v = get(t)
    if (at != words.length) throw Error("Extra words after value")
    return v
}
