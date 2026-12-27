// The core for a mutually recursive family passes an induction table.
// Recover the smaller calls from its projections. Only the table indices
// are static. Each argument of the recursive call is a run-time value.
import {T, family, data, ctors, raw, j, head, fn, tail, list, generic} from "../../same-state/gen/core"
import {matrices} from "../../same-state/gen/history"
import {fields, fold} from "../../same-state/gen/alphabet"
import {signature} from "../../same-state/gen/types"
import {Term, Job, app, atom, open, parts, stop} from "./terms"

const tables = new Map<string,Map<string,string>>()
for(const [k,b] of raw){
    if(!k.startsWith('"julia.')||k.includes("@"))continue
    const core=b.match(/^λ [^.]+\. ("julia\.[^"]+\.@\d+") /)?.[1]
    if(!core)continue
    const d=raw.get(core)?.match(/"(julia\.State\.\w+)\.rec_below"/)?.[1]
    if(!d)continue
    const table=core.split(".@")[0]
    if(!tables.has(table))tables.set(table,new Map())
    tables.get(table)!.set('"'+d+'"',k)
}

function curry(ts:T[],out:T,body:(xs:Term[])=>Term,xs:Term[]=[]):Term{
    if(!ts.length)return body(xs)
    return {...atom("lam",fn(ts,out)),body:x=>curry(ts.slice(1),out,body,[...xs,x])}
}

export function mutual(job:Job,hidden:Term):Term{
    const linear=hidden.key=="X.tabulateList",single=linear||hidden.key=="X.tabulateTy"
    const group=linear?[list]:family
    const table=single?new Map([[group[0],job.k]]):tables.get(hidden.key.split(".@")[0])
    if(!table)stop("unmapped recursion")
    const tab=single?hidden:open(hidden.key,[],hidden.args)
    const subject=tab.args[group.length],d=head(subject.t)
    const def=tab.args[group.indexOf(d)]
    if(!tab.key.startsWith("X.tabulate")||!def)stop("unknown table")
    const m=open(def.key,[],def.args)
    const matrix=matrices.get(m.key.slice(2))
    if(!matrix)stop("unknown matrix")
    const {rows,outer}=matrix, rest=tab.args.slice(group.length+1)
    const prefix=single?def.args:hidden.args.slice(0,hidden.args.indexOf(subject))
    const result=hidden.t
    type Env=Map<string,Term>
    type Path=Map<Term,Term[]>
    const env:Env=new Map(outer.map((v,i)=>[v,def.args[i]]))
    env.set("z.0",subject)
    env.set("z.1",subject)
    matrix.rest.forEach((v,i)=>env.set(v,rest[i]))
    function fetch(key:string,scope:Env,paths:Path):Term{
        if(scope.has(key))return scope.get(key)!
        const [v,...ps]=key.split(".")
        let x=scope.get(v)
        if(!x)stop("unknown history variable "+key)
        for(const p of ps){
            x=paths.get(x)?.[Math.floor(+p/2)]
            if(!x)stop("unknown descendant "+key)
            if(+p%2==0){
                const k=table!.get(head(x.t))
                if(!k)stop("no companion "+key)
                const child=x
                // Each companion has its own parameters. The type and value
                // cases need not take the same number, as in can_be_made.
                const sig=parts(signature(k).type), ts=sig.ts.slice()
                const caller=job.args.indexOf(subject)
                const slot=caller<0?(single?prefix.length:ts.length-1):caller+ts.length-job.args.length
                if(slot<0||head(ts[slot])!=head(child.t))stop("unknown recursive argument")
                ts.splice(slot,1)
                return {...atom("smaller",fn(ts.slice(prefix.length),sig.out)),recur:args=>{
                    const xs=[...prefix,...args]
                    xs.splice(slot,0,child)
                    return app(atom(k,signature(k).type),...xs)
                }}
            }
        }
        return x
    }
    function build(indices:number[],level:number,env:Env,paths:Path):Term{
        const row=rows[indices[0]],s=row.splits[level]
        if(!s){
            const leaf=app(m.args[indices[0]],...row.args.map(v=>fetch(v,env,paths)))
            return app(leaf,...rest.slice(rest.length-parts(leaf.t).ts.length))
        }
        const src=fetch(s.actual[0],env,paths)
        const arms=data.get(s.d)!.map(c=>{
            const matching=indices.filter(i=>rows[i].splits[level].key==c.key)
            const branch=rows[matching[0]].splits[level],f=fields(c,generic.has(s.d)?src.t[1]:"A",result)
            return curry(f.ts,result,vs=>{
                const scope=new Map(env),children=new Map(paths)
                const actual=branch.actual.slice(1).map(k=>fetch(k,env,paths))
                if(!level)actual.push(...rest)
                branch.locals.forEach((v,i)=>scope.set(v,actual[i]))
                const rec:Term[]=[]
                branch.fields.forEach((v,i)=>{
                    const item=vs[f.vs.indexOf("v"+i)]
                    scope.set(v,item)
                    if(group.includes(head(item.t)))rec.push(item)
                })
                children.set(src,rec)
                return build(matching,level+1,scope,children)
            })
        })
        return {...atom(fold(s.d),result),args:[...arms,src]}
    }
    return build(rows.map((_,i)=>i),0,env,new Map())
}
