// One clause per path through the quoted pattern matrix. Compare the
// source eliminator on that path to the leaf reached by Core, including
// the projections that demand results inside the children's histories.
import type {Expr as Match} from "../one-evaluator/gen/history"
import type {T} from "../one-evaluator/gen/core"
import {ids, type Model} from "./model"
import {apps, context, extraImports, last, rules, turn, type Arg, type Expr} from "./operators"

type Matrices = typeof import("../one-evaluator/gen/history").matrices
type Value = Expr & {value:string}
type Path = {
    env: Map<string,Value>
    pats: Map<string,string>
    steps: ((proof:string)=>string)[]
    used: number
}

// Some branches accept further arguments after the scrutinee. The
// generated instruction curries over the largest number of extra inputs.
function extra(x:Match):number {
    return "id" in x ? 0 : Math.max(...x.arms.map(a=>a.locals.length-x.args.length+extra(a.tree)))
}

export function matrices(m:Model, {matrices}: {matrices:Matrices}) {
    const {tc, types, core, family, number, pat} = m
    const {app, field, parameters, select, term} = rules(m)
    const lines:string[] = []
    for (const [key,{full,inputs,expr,key:rhs}] of matrices) {
        const more = ids(extra(expr),"b"), names = inputs.concat(more)
        const n = names.length, ts:T[] = types.domains(full,n), result:T = types.after(full,n)
        const defs:string[] = [], clauses:string[] = []
        const initial:Path = {env:new Map(),pats:new Map(),steps:[],used:0}
        for (const [i,name] of names.entries()) {
            const e = last(n-1-i,"q"+i)
            if (name==="z") {
                initial.pats.set(name,"(root, kids)")
                initial.env.set("z.0",{...turn(e,"L"),value:"root"})
                initial.env.set("z.1",{...turn(e,"R"),value:"kids"})
            } else initial.env.set(name,{...e,value:name})
        }
        function expand(s:Path,name:string):string {
            return name.replace(/\b(?:root|[uvab]\d+|z)\b/g,x=>s.pats.has(x)?expand(s,s.pats.get(x)!):x)
        }
        function get(s:Path,name:string):Value {
            const direct = s.env.get(name)
            if (direct) return direct
            // Each child has two source projections. Select its thunk
            // and force it once to obtain either the answer or its table.
            const j=name.lastIndexOf("."), k=Number(name.slice(j+1))
            if (j<0 || !Number.isInteger(k) || k<0) throw Error(key+" unknown slot "+name)
            const h=get(s,name.slice(0,j))
            const thunk=turn(h,"R".repeat(Math.floor(k/2))+"L")
            const pair={c:"(now "+thunk.c+")",p:"(nowE "+thunk.p+")"}
            return {...turn(pair,k%2?"R":"L"),value:h.value+"."+k}
        }
        function walk(s:Path,x:Match):string {
            if ("id" in x) {
                let f:Arg = {...get(s,"p"+x.id),t:ts[x.id]}
                for (const v of x.env.concat(more.slice(s.used))) {
                    const y=get(s,v)
                    f=app(f,{...y,value:expand(s,y.value)})
                }
                const proof=s.steps.reduceRight((p,step)=>step(p),f.p)
                clauses.push("prove"+key+" "+apps(names.map(v=>expand(s,v)))+" = "+proof)
                return f.c
            }
            const scr=get(s,x.scr), arms=family(x.d).map(()=>"(C.lit 0)")
            const id="arms"+key+"_"+defs.length, pos=defs.push("")-1
            for (const a of x.arms) {
                const c=core.ctors.get(a.c), tag=number(c)
                const branch:Path = {env:new Map(s.env),pats:new Map(s.pats),used:s.used,
                    steps:s.steps.concat(select(scr,x.d,id,tag).wrap)}
                branch.pats.set(scr.value,pat(c,a.fields))
                a.fields.forEach((v,i)=>branch.env.set(v,{...field(scr,x.d,i),value:v}))
                a.locals.forEach((v,i)=>branch.env.set(v,get(s,x.args[i]??more[branch.used++])))
                arms[tag]=walk(branch,a.tree)
            }
            defs[pos]="abbrev "+id+" : List Code\n"+id+" = [ "+arms.join(", ")+" ]"
            return select(scr,x.d,id,0).c
        }
        const code=walk(initial,expr), mean="mean"+key
        const goal="pub prove"+key+" : "+parameters(names,ts)+"Eval "+code+" "+context(n)+
            " (Rep "+tc(result)+" ("+mean+" "+names.join(" ")+"))"
        lines.push("abbrev "+mean+" : El "+tc(full),mean+" = "+rhs,...defs.reverse(),goal,...clauses,
            term(key,full,n,mean,{c:code,p:"(prove"+key+" "+apps(names)+")"},[],names))
    }
    m.save("Patterns",lines.join("\n"),extraImports)
}
