// Evaluate a selector on a closed enumeration case. The chosen function
// itself stays behind the checked word boundary in the digits crate.
import {data,j,tail} from "../../same-state/gen/core"
import {rows} from "../digits/generate"
import {Term,open,builtins,folds,app,atom,stop} from "./terms"

export const opType=j("Names.Intrinsic")
const collectors=["two","test","quotient","shift"]
export const operations=[...collectors,"checked_quotient"].flatMap(rows)
export const conversions=rows("convert")
export const unary=rows("one")
export function select(x:Term):Term|undefined{
    const i=builtins.get(x.args[0]?.key)
    if(!i||!(x.key.startsWith('"julia.Bits.')||x.key==j("Intrinsics.change")))return
    const cs=data.get(opType)!, n=cs.findIndex(c=>c.key==i)
    if(n<0)return
    const f=open(x.key,x.params,x.args)
    if(folds.get(f.key)!=opType||f.args[cs.length]!=x.args[0])return
    const r=app(f.args[n],...f.args.slice(cs.length+1))
    if(r.key=="S.nothing")return r
    if(r.key=="S.just"&&(x.key==j("Intrinsics.change")||x.key==j("Bits.checked_quotient")))return r
    if(r.key=="S.just"&&[...collectors,"convert","one"].includes(tail(x.key)))return {...r,args:[atom("digits::"+tail(i),r.args[0].t)]}
    stop("selector "+tail(x.key))
}
