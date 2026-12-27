// Outside the move's enabled cases, start at every remaining closed
// signature. A polymorphic function must first be used at a concrete type.
// Calls into a missing or overlarge worker refuse. Iterate to remove clients
// left without a single successful return.
import {reach,j} from "../../same-state/gen/core"
import {signature} from "../../same-state/gen/types"
import {Job,make,stop,Stop,short} from "./terms"
import {Lower} from "./lower"
import {rt} from "./data"

export type Output={g:Lower,code:string}
// These need a proof beyond the default tactic. Refuse a call at this
// frontier, just as for an unsupported type. Never emit an unchecked body.
const excluded=new Set(`
Characters.category_name Flags.free_in Layout.may_meet Define.called_name
Choice.below_each Choice.below_arms Choice.below_every Choice.renamed Record.pads_in
TypeRows.names_own TypeRows.sort_text TypeRows.within_all
`.trim().split(/\s+/).map(j))
export function others(known:Map<string,Output>,active:(k:string,c:string)=>boolean){
    const pending=new Map<string,Job>(),omit=new Set<string>()
    const all=[...reach(["Step.move","Choice.ours","Run.booted"].map(j))]
        .filter(k=>k.startsWith('"julia.')&&!k.includes("@")).sort()
    function add(job:Job){
        if(known.has(job.id))return job.id
        if(omit.has(job.id)||excluded.has(job.k)||job.k.includes(".@"))stop(short(job.k))
        if(pending.has(job.id))return job.id
        try{
            job.inputs.forEach(a=>rt(a.t))
            rt(job.result)
        }catch{stop("unrepresented type of "+short(job.k))}
        pending.set(job.id,job)
        return job.id
    }
    for(const k of all){
        if(signature(k).tvars.length)continue
        try{add(make(k))}catch(e){if(!(e instanceof Stop))throw e}
    }
    const out=new Map<string,Output>()
    for(;;){
        const before=omit.size
        for(const job of pending.values()){
            if(omit.has(job.id))continue
            const saved=out.get(job.id)
            if(saved&&![...saved.g.uses].some(id=>omit.has(id)))continue
            const g=new Lower(job,add,active)
            const code=g.write()
            for(const id of g.uses)if(!code.includes(id+"(depth -"))g.uses.delete(id)
            if(code.split("\n").length>160||!code.includes("return Some(")){
                omit.add(job.id)
                out.delete(job.id)
            }else out.set(job.id,{g,code})
        }
        if(omit.size==before)break
    }
    return out
}
