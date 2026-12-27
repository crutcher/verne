// Ask for one continuation from each open path. These are proposals.
// Neither the printed normal forms nor our parsing enters the proof.
import {readFileSync, writeFileSync, existsSync} from "node:fs"
const read=(p:string)=>readFileSync(p,"utf8")
const names="abcdefghij".split("")
type Job={id:string,steps:number,m:number,n:number,path:number[][]}
// The automated reader handles a single backing store. Multi-vector
// dispatch goes to the separate, unscored prefix check in Place.
const cases:Job[]=read("info.tsv").trim().split("\n").filter(l=>!l.split("\t")[2].includes(",")).map(l=>{
    const [id,k,t]=l.split("\t"), [m,n]=t.split(":").map(Number)
    return {id,steps:Math.max(750,Number(k)+450),m,n,path:[]}
})
const key=(j:Job)=>j.id+"_"+j.path.map(x=>x[1]).join("")
const start=(j:Job,free:boolean)=>{
    let a="(boot C.f"+j.id+" C.a"+j.id+")", last=0
    if (free) a="(put "+j.m+" 0 [ "+names.slice(0,j.n).join(", ")+" ] "+a+")"
    for(const [i,w] of j.path) {
        a="(fork (quietly ours "+(i-last)+" "+a+") "+(w?"true":"false")+")"
        last=i+1
    }
    return a
}
function ask(js:Job[], index:number) {
    const code=`from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from std.Bool use true, false
from julia.Choice use ours
from julia.Run use quietly
from own.Observe use boot, put
from own.Cuts use walk, Log, fork
use own.Cases as C
abbrev pub q : ${"ℕ → ".repeat(10)}List (ℕ × Log)
q ${names.join(" ")} = [
${js.map((j,i)=>{
    const k=(j.path.at(-1)?.[0]??-1)+1
    return `  (${90001+i}, walk ${j.steps-k} ${k} ${j.m} ${j.n} [] ${start(j,false)} ${start(j,true)})`
}).join(",\n")} ]
`
    writeFileSync("src/Survey.antt",code)
    const path="read-"+index+".txt"
    if(!existsSync(path+".jobs") || read(path+".jobs")!==code) {
        const r=Bun.spawnSync(["timeout","-k","1","102s",process.env.ANTT!,"nf","-j","1","--process-memory","3GiB","src/Survey.antt","q"],{stdout:"pipe",stderr:"pipe"})
        if (!r.success) throw Error("nf "+js.map(key)+" "+r.exitCode+" "+r.stderr.toString().slice(0,500))
        writeFileSync(path,r.stdout)
        writeFileSync(path+".jobs",code)
    }
    const results=read(path).split(/\(900\d\d, /).slice(1)
    if(results.length!==js.length)throw Error("missing answer")
    return results
}
function guard(g:string){
    const fields=g.split("Prim.Native.Nat.compare ")[1]?.split(" as ")[0]??""
    const args=fields.replaceAll(/\(Prim.Native.Nat.◌%◌ \(Prim.Native.Nat.◌\+◌ ([a-j]) 9223372036854775808\) 18446744073709551616\)/g,"$1").replace("(Prim.Native.Nat.suc ","").replaceAll(")","").split(" ")
    if(args.length!==2) throw Error("condition "+g.slice(0,200))
    if(fields.includes("9223372036854775808")) {
        const [x,y]=args.map((a,i)=>/^[a-j]$/.test(a)?a:String(BigInt(a)-(1n<<63n)-(i===0?1n:0n)))
        return [x,"<",y]
    }
    return [args[0],"==",args[1]]
}
function consume(j:Job,raw:string,queue:Job[],trees:any) {
    const pair=raw.split("std.Option.some (julia.State.returned ")
    if(pair.length!==2) throw Error(key(j)+" no answer "+raw.slice(-350))
    const [answer]=pair[1].split(", std.Option.some (std.Option.some",2)
    const words=(s:string)=>[...s.matchAll(/julia.State.bits \(julia.State.named (12|16) julia.State.empty\) ([0-9]+|[a-j])\)/g)].map(m=>m[2])
    const old=words(raw.slice(raw.indexOf(", std.Option.some (std.Option.some")))
    if(old.length!==j.n) throw Error("missing cells "+key(j))
    let root=trees[j.id]??={...j,tree:{}}
    let t=root.tree
    for(const [i,w] of j.path) t=t[w]
    const seen=j.path.slice()
    for (const m of pair[0].matchAll(/\((\d+), ([01]), (\(elim .*?)\) ∷/g)) {
        const i=Number(m[1]), w=Number(m[2])
        t.pos=i
        t.test=guard(m[3])
        t[0]={}; t[1]={}
        queue.push({...j,path:[...seen,[i,1-w]]})
        seen.push([i,w]); t=t[w]
    }
    // Keep the observed type too. A pair of words may be a range.
    const name=answer.match(/^\(julia.State\.(bits|struct|ref) \(julia.State.named (\d+) /)
    if(!name)throw Error("unknown result "+answer.slice(0,100))
    t.tag=name[2]
    t.val=name[1]==="ref"?["alias"]:words(answer)
    t.cells=old
    console.log(key(j),seen.length,t.val.join(","))
}
// Finish the small arrays' initial paths before queueing continuations.
// Bound each invocation by the sum of the proposed path budgets.
function batch(jobs:Job[]){
    const group:Job[]=[]
    let cost=0
    while(jobs.length && cost+jobs[0].steps<4800) {
        const j=jobs.shift()!
        group.push(j); cost+=j.steps
    }
    if(!group.length)throw Error("probe budget exceeded")
    return group
}
const initial=cases.filter(c=>c.n<=6)
const todo=cases.filter(c=>c.n>6), trees:any={}
let startIndex=-1
while(initial.length){
    const group=batch(initial)
    const answers=ask(group,startIndex--)
    group.forEach((j,i)=>consume(j,answers[i],todo,trees))
}
let index=0
const priority="D0012 Control D0617 D0512 D0752 D0751 D0625 D0623 D0753 D0750"
while(todo.length){
    if (index === Number(process.env.LIMIT)) break
    todo.sort((a,b)=>priority.indexOf(a.id)-priority.indexOf(b.id))
    const group=batch(todo)
    if(index>=100) throw Error("probe budget exceeded")
    console.log("ask",index,group.map(key).join(" "))
    let out=ask(group,index++)
    group.forEach((j,i)=>consume(j,out[i],todo,trees))
    writeFileSync("trees.json",JSON.stringify(trees,null,1))
}
