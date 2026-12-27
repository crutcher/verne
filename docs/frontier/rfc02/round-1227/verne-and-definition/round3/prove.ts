// Reconstruct both straight-line stretches between comparison sites.
// The root theorems call the unmodified machines on their original starts.
import {readFileSync,writeFileSync,appendFileSync} from "node:fs"
const trees=JSON.parse(readFileSync("trees.json","utf8"))
const info=readFileSync("info.tsv","utf8").trim().split("\n").map(x=>x.split("\t"))
const files:string[]=[]
function moduleFile(name:string,body:string,check=true){
    writeFileSync("src/"+name+".antt",body+"\n")
    appendFileSync("src/Lib.antt","pub mod "+name+"\n")
    if(check)files.push(name)
}
const names="abcdefghij".split("")
const list=(xs:string[])=>"[ "+xs.join(", ")+" ]"
const app=(f:string,xs:string[])=>xs.reduce((s,x)=>"(bind "+s+' (bytes "' + x+'") '+f+x+"))","base_process")
function emit(j:any){
    const {id,n,m,steps,tree}=j, xs=names.slice(0,n), words=xs.join(" ")
    if(info.find(row=>row[0]===id)?.[2]!==m+":"+n)throw Error(id+" changed storage")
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
        if(a==="alias")return julia?"(1, "+t.cells.join(", ")+")":"(alias first)"
        if(t.tag==="12") return julia?(a==="1"?"true":"false"):"(flag "+(a==="1"?"true":"false")+")"
        if(t.tag==="10" && b)return julia?"("+a+", "+b+")":"(pair "+a+" "+b+")"
        if(t.tag===range && b)return julia?"("+a+":"+b+")":"(span "+t.tag+" "+a+" "+b+")"
        if(t.tag!=="16" || b || !a)throw Error("unsupported result")
        return julia?a:"(word "+a+")"
    }
    const fn="kept"+id
    const used=ps.length===0?xs:xs.filter(x=>value(tree,true).split(/[^a-z]+/).includes(x))
    const entry=fn+"("+[...used,...(ps.length?["flags"]:[])].join(", ")+")"
    const actual=value(tree,true,i=>"flags["+(i+1)+"]")
    const pre=ps.length?"flags = ("+cmp.join(", ")+",)\n":""
    const writes=tree.cells?.flatMap((x:string,i:number)=>x===xs[i]?[]:[xs[i]+" = result["+(i+2)+"]"])??[]
    const invoke=writes.length?["result = "+entry,...writes,"result[1]"].join("\n"):entry
    const source=entry+" = "+actual+"\n"+invoke+"\n"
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
from julia.State use State, Val, returned, bits
from julia.Known use Int64
from julia.Driven use Host
from julia.Run use quietly
from julia.Choice use ours
from own.Observe use put, boot, observe, read
from own.Cuts use fork
use own.Cases as C
from own.Match use Out, word, flag, pair, span, alias, lt
from own.Target use after, bind, run, signed, done, same
from Rattle.base.specs.Int64 use W, less
from Rattle.base.specs use int, bool, tuple, of_list
from Rattle.cli.specs use base_process
from Rattle.eval.specs.Foreign use Answer
from Rattle.eval.specs.Process use Process

abbrev entry : ${"ℕ → ".repeat(n)}State
entry ${words} = put ${m} 0 ${list(xs)} (boot C.f${id} C.a${id})

pub input : ${args} →
  read ${m} 0 ${n} (entry ${words}) ≡ ${list(xs.map(x=>"some (some (bits Int64 "+x+"))"))}
input ${words} = refl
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
definition hst ${words} = ${pf}`)
    const boundary=out.length
    out.push(`abbrev pub src : List ℕ
src = bytes ${JSON.stringify(pre+source)}
abbrev slots : List (List ℕ)
slots = ${list(xs.map(x=>'bytes "'+x+'"'))}
abbrev env : ${"ℕ → ".repeat(n)}Process
env ${words} = ${app("(int ",xs)}`)
    const host="(S : Type 0) (fa : Answer S) (st : S)", bind="S fa st "+words
    let rhs="refl"
    const action=`run fa st (env ${words}) src slots`
    if(ps.length){
        const env=`(tuple (of_list ${list(ps.map(p=>"bool "+p))}))`
        const body=[`pub resume : ${host} ${args} (${ps.join(" ")} : Bool) →
  after fa st (env ${words}) src slots ${env} ≡ done st ${list(post)} ${value(tree)}.1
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


pub computed : ${host} ${args} →
  ${action} ≡ done st ${list(post)} ${semi}.1
unfolding own.File.RUN
computed ${bind} = ${rhs}`)
        rhs=`computed ${bind} ∙ ap (λ v. done st ${list(post)} v.1) (align ${words} ${xs.map(x=>"h"+x).join(" ")})`
    }
    out.push(`pub target : ${host} ${args} ${xs.map(x=>"(h"+x+" : "+x+" < W)").join(" ")} →
  ${action} ≡ done st ${list(post)} (shared ${words}).1
unfolding own.File.RUN
target ${bind} ${xs.map(x=>"h"+x).join(" ")} = ${rhs}`)
    // The largest cases each need two bounded checks. Both import the
    // very same answer declaration, with no postulates about its value.
    if(["D0753","D0750","D0625","D0623"].includes(id)){
        const [imports,initial]=out[0].split("\n\nabbrev entry")
        const head=imports.split("\n")
        const common=head.filter(x=>!/^from (Rattle|own.Target|text\.)/.test(x))
        const shared="from own."+id+"Answer use shared"
        moduleFile(id+"Answer",common.filter(x=>!/^((use own)|(from (julia|own\.(Observe|Cuts))))/.test(x)).join("\n")+"\n\n"+out[1],false)
        moduleFile(id+"Source",[common.join("\n")+"\n"+shared,"abbrev entry"+initial,...out.slice(2,boundary)].join("\n\n"))
        const right=head.filter(x=>!/^((use own)|(from (julia|own\.(Observe|Cuts))))/.test(x))
        moduleFile(id+"Target",[right.join("\n")+"\n"+shared,...out.slice(boundary)].join("\n\n"))
    }else moduleFile(id,out.join("\n\n"))
    console.log(id,cmp.length,"distinct tests,",JSON.stringify(tree).split('"val"').length-1,"leaves")
}
const range=readFileSync("src/Cases.antt","utf8").match(/^UnitRange′ = (\d+)/m)?.[1]
for (const id of process.argv.slice(2))emit(trees[id])
writeFileSync("check.list",files.join("\n")+"\n")
