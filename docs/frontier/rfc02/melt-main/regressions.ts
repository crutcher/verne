// Reuse the original program's live nodes. Only the root changes.
// A failed projection used to leave both calls without an answer.
import {code, Op, num, zero, one, nil, cons, pair, type V, equal, loadCode} from "../melt/values"
import {run,stats} from "../melt/counter"
import {write} from "./stage"
import type {emit} from "./backend"

export function probes(dir:string,{text,globals}:ReturnType<typeof emit>){
    const results: {key:string,status:string,ticks:number}[]=[]
    const call=code(Op.Call)
    function check(key:string,args:V[],expected:V){
        const file=dir+"/probe.core",ref=globals.get('"Rattle.eval.specs.'+key+'"')
        if(!ref)throw Error("Missing "+key)
        write(file,text+"answer = "+ref+"\n")
        const t=stats()
        let x=run(loadCode(file).root,zero)
        for(const arg of args)if(x)x=run(call,pair(x,arg),t)
        results.push({key,status:!x?"no result":equal(x,expected)?"matches":"different",ticks:t.ticks})
    }
    check("Reflect.materialize_all",[zero,nil,nil,nil],pair(one,pair(nil,zero)))
    const tuple=pair(num(4),pair(pair(num(17),zero),zero))
    check("Builtins.print_value",[tuple],cons(num(40),cons(num(41),nil)))
    return results
}

export function regressions(dir:string,out:ReturnType<typeof emit>){
    for(const p of probes(dir,out)){
        if(p.status!=="matches")throw Error(p.key+" gave "+p.status)
        console.log(p.key,"matches Regressions.antt")
    }
}
