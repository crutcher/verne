// Reconstruct both straight-line stretches between comparison sites.
// The root theorems call the unmodified machines on their original starts.
import {readFileSync,writeFileSync} from "node:fs"
const trees=JSON.parse(readFileSync("trees.json","utf8"))
const names="abcdefghij".split("")
const list=(xs:string[])=>"[ "+xs.join(", ")+" ]"
const app=(f:string,xs:string[])=>xs.reduce((s,x)=>"(bind "+s+' (bytes "' + x+'") '+f+x+"))","base_process")
function emit(j:any){
    const {id,n,m,steps,tree}=j, xs=names.slice(0,n), words=xs.join(" ")
    const args="("+words+" : ℕ)", cmp:string[]=[], table=new Map<string,number>()
    const setup=(t:any)=>{
        if(t.val)return
        if(!t.test)throw Error(id+" unfinished")
        let key=t.test.join(" ")
        if(!table.has(key)){ table.set(key,cmp.length);cmp.push(key) }
        t.i=table.get(key)
        setup(t[0]);setup(t[1])
    }
    setup(tree)
    const ps=cmp.map((_,i)=>"p"+i)
    const pred=(index:number,mode="lt")=>{
        const [a,o,b]=cmp[index].split(" ")
        return o==="<" ? "("+mode+" "+a+" "+b+")" : mode==="less"?"(eqb "+a+" "+b+")":"(cond (eqb "+a+" "+b+") true false)"
    }
    const value=(t:any,julia=false,sub=(i:number)=>ps[i]):string=>{
        if(t.test){
            const [b,y,z]=[sub(t.i),value(t[1],julia,sub),value(t[0],julia,sub)]
            return julia?`(${b} ? ${y} : ${z})`:`(cond ${b} ${y} ${z})`
        }
        let [a,b]=t.val
        if(a==="alias")return julia?"(1, "+t.cells.join(", ")+")":"(alias first "+list(t.cells)+")"
        if(["D0512","D0753","D0083"].includes(id)) return julia?(a==="1"?"true":"false"):"(flag "+(a==="1"?"true":"false")+")"
        if(id==="D0750")return julia?"("+a+":"+b+")":"(span "+t.range+" "+a+" "+b+")"
        if(b)return julia?"("+a+", "+b+")":"(pair "+a+" "+b+")"
        return julia?a:"(word "+a+")"
    }
    const fn="kept"+id
    const used=ps.length===0?xs:xs.filter(x=>value(tree,true).split(/[^a-z]+/).includes(x))
    const entry=fn+"("+[...used,...(ps.length?["flags"]:[])].join(", ")+")"
    const actual=value(tree,true,i=>"flags["+(i+1)+"]")
    const pre=ps.length?"flags = ("+cmp.join(", ")+",)\n":""
    const source=entry+" = "+actual+"\n"+entry+"\n"
    writeFileSync(id+".jl",pre+source)
    const core=value(tree,false,i=>pred(i)), post=tree.cells??xs
    const rec=(x:any)=>{if(x.test){rec(x[0]);rec(x[1])}else if(String(x.cells)!==String(post)) throw Error("branching write")}
    rec(tree)
    const out=[`-- Generated from the observed comparisons. Every path ends in a checked leaf.
from Prim.Native.Nat use ℕ, ◌<◌
from native.Bool use eqb
from std.Bool use Bool, true, false, cond
from std.List use List, [], ◌∷◌
from std.Option use some, none
from std.Path use ap, refl, sym, ◌∙◌, ◌≡◌
from text.TextBytes use bytes
from julia.State use State, Val, returned
from julia.Driven use Host
from julia.Run use quietly
from julia.Choice use ours
from own.Observe use put, boot, observe
from own.Cuts use fork
use own.Cases as C
from own.Match use Out, word, flag, pair, span, alias
from Rattle.lower.specs.Run use ran_to, ran
from Rattle.base.specs use ok
from own.Target use prefix, continue, bind, run, lt, signed, done, same
from Rattle.base.specs.Int64 use W, less
from Rattle.base.specs use int, bool, tuple, of_list
from Rattle.cli.specs use base_process
from Rattle.eval.specs.Foreign use Answer
from Rattle.eval.specs.Process use Process

abbrev entry : ${"ℕ → ".repeat(n)}State
entry ${words} = put ${m} 0 ${list(xs)} (boot C.f${id} C.a${id})
`]
    if(id==="Control")out.push(`abbrev first : Val
first = elim C.aControl [ x ∷ _ ↦ x | [] ↦ C.fControl ]`)
    out.push(`abbrev pub shared : ${"ℕ → ".repeat(n)}Out
shared ${words} = ${core}`)
    const goal=(k:number,state:string,v:string)=>`observe hst ${k} ${state} ≡ ([], some (returned ${v}.0), (entry ${post.join(" ")}).heap)`
    function prove(t:any,path:string,prev:string,base:number):string {
        if(!t.test)return "refl"
        const split="cut"+path,node="proof"+path
        const state="("+split+" "+words+" choice)"
        out.push(`abbrev ${split} : ${"ℕ → ".repeat(n)}Bool → State
${split} ${words} choice = fork (quietly ours ${t.pos-base} ${prev}) choice`)
        const calls=[0,1].map(k=>prove(t[k],path+k,state.replace("choice",String(!!k)),t.pos+1))
        const cond=`(cond choice ${value(t[1],false,i=>pred(i))} ${value(t[0],false,i=>pred(i))})`
        out.push(`pub ${node} : (hst : Host) ${args} (choice : Bool) →
  ${goal(steps-t.pos-1,state,cond)}
${node} hst ${words} false = ${calls[0]}
${node} hst ${words} true = ${calls[1]}`)
        return node+" hst "+words+" "+pred(t.i)
    }
    const pf=prove(tree,"","(entry "+words+")",0)
    out.push(`pub definition : (hst : Host) ${args} →
  ${goal(steps,"(entry "+words+")","(shared "+words+")")}
definition hst ${words} = ${pf}

abbrev pub src : List ℕ
src = bytes ${JSON.stringify(source)}
abbrev env : ${"ℕ → ".repeat(n)}Process
env ${words} = ${app("(int ",xs)}`)
    const host="(S : Type 0) (fa : Answer S) (st : S)", bind="S fa st "+words
    let rhs="refl"
    const action=ps.length?`continue fa src (prefix fa st (env ${words}) pre)`:`run fa st (env ${words}) src 0`
    if(ps.length){
        const env=`(bind (env ${words}) (bytes "flags") (tuple (of_list ${list(ps.map(p=>"bool "+p))})))`
        const body=[`pub resume : ${host} ${args} (${ps.join(" ")} : Bool) →
  run fa st ${env} src 0 ≡ some (${value(tree)}.1, st)
unfolding own.File.RUN`]
        const branches=(t:any,pattern:string[])=>{
            if(!t.test){body.push("resume "+bind+" "+pattern.join(" ")+" = refl");return}
            for(let k of [0,1]){
                let pat=pattern.slice()
                if(pat[t.i]!==ps[t.i] && pat[t.i]!==String(!!k))continue
                pat[t.i]=String(!!k); branches(t[k],pat)
            }
        }
        branches(tree,ps);out.push(body.join("\n"))
        rhs="resume "+bind+" "+cmp.map((_,i)=>pred(i,"less")).join(" ")
        const links:string[]=[]
        for(const [k,q] of cmp.entries()){
            const [x,op,y]=q.split(" ")
            const bound=(v:string)=>xs.includes(v)?"h"+v:"(omega)"
            if(op==="<" || op==="==") {
                const term=value(tree,false,i=>i===k?"u":pred(i,i<k?"lt":"less"))
                const lemma=op==="<"?`signed ${x} ${y} ${bound(x)} ${bound(y)}`:`same (eqb ${x} ${y})`
                links.push(`ap (λ u. ${term}) (sym (${lemma}))`)
            }
        }
        const bounds=xs.map(x=>"(h"+x+" : "+x+" < W)").join(" ")
        const semi=value(tree,false,i=>pred(i,"less"))
        out.push(`pub align : ${args} ${bounds} → ${semi} ≡ shared ${words}
align ${words} ${xs.map(x=>"h"+x).join(" ")} = ${links.join("\n  ∙ ")}

abbrev pub pre : List ℕ
pre = bytes ${JSON.stringify(pre)}
pub comparisons : ${host} ${args} →
  let v = tuple (of_list ${list(cmp.map((_,i)=>"bool "+pred(i,"less")))}) in
  prefix fa st (env ${words}) pre ≡ some (ran_to (ran (ok v)) (bind (env ${words}) (bytes "flags") v) 0, st)
unfolding own.File.RUN
comparisons ${bind} = refl

pub computed : ${host} ${args} →
  ${action} ≡ some (${semi}.1, st)
unfolding own.File.RUN
computed ${bind} = ap (continue fa src) (comparisons ${bind}) ∙ ${rhs}`)
        rhs=`computed ${bind} ∙ ap (λ v. done st v.1) (align ${words} ${xs.map(x=>"h"+x).join(" ")})`
    }
    out.push(`pub target : ${host} ${args} ${xs.map(x=>"(h"+x+" : "+x+" < W)").join(" ")} →
  ${action} ≡ some ((shared ${words}).1, st)
unfolding own.File.RUN
target ${bind} ${xs.map(x=>"h"+x).join(" ")} = ${rhs}`)
    writeFileSync("src/"+id+".antt",out.join("\n\n")+"\n")
    console.log(id,cmp.length,source.split("\n").at(-3))
}
for (const id of process.argv.slice(2))emit(trees[id])
