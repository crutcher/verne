// A postorder tree for an input whose naturals need more than a word.
// Zero joins the previous two subtrees. A positive count introduces
// that many limbs of a natural, least significant limb first.
import {writeFileSync} from "node:fs"
import type {Value} from "../../evaluator/answer"
import {type T, head, nat, bool} from "../../same-state/gen/core"
import {cases, compact, tag, state, input} from "../gen/schema"
import {encode} from "../../all-by-script/driver/wire"

export function tree(type:T, value:Value) {
    const words:bigint[] = []
    const todo: (null | [T,Value])[] = [[type,value]]
    while (todo.length) {
        const job = todo.pop()!
        if (!job) { words.push(0n); continue }
        const [t,x] = job
        if (t===nat) {
            if (typeof x!=="string" || !/^\d+$/.test(x)) throw Error("Expected a natural")
            let n = BigInt(x)
            const begin = words.length
            words.push(0n)
            do {
                words.push(BigInt.asUintN(64,n))
                n >>= 64n
            } while (n)
            words[begin] = BigInt(words.length - begin - 1)
            continue
        }
        if (typeof x==="string") throw Error("Unexpected number")
        const cs = cases(t), i = cs.findIndex(c=>c.ctor===x.ctor)
        if (i < 0 || cs[i].fields.length!==x.args.length) throw Error("Invalid constructor "+x.ctor)
        const {fields,keys}=cs[i], d=head(t)
        const parts:[T,Value][] = fields.map((f,k)=>[f,x.args[k]])
        if (!keys) parts.unshift([nat,String(tag(d,i))])
        if (t!==bool && (!compact(d) || !fields.length)) parts.push([nat,"0"])
        for (let k=1;k<parts.length;k++) todo.push(null)
        for (let k=parts.length-1;k>=0;k--) todo.push(parts[k])
    }
    return words
}

export function fixture(file:string, stateValue:Value, log:[number,Value][]) {
    const words = tree(state,stateValue)
    words.unshift(BigInt(words.length))
    words.push(BigInt(log.length))
    for (const [i,u] of log) {
        words.push(BigInt(i))
        encode(input,u,words)
    }
    writeFileSync(file,new BigUint64Array(words))
}
