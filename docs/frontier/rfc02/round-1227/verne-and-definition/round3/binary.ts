// Exercise the archived binary on the exact sampled calls and on the
// emitted text. For the latter, bind the scalar inputs and print its value.
import {readFileSync, writeFileSync} from "node:fs"
const read=(file:string)=>readFileSync(file,"utf8")
function execute(file:string,text:string){
    writeFileSync(file,text)
    const r=Bun.spawnSync(["timeout","-k","1","5s",process.env.VERNE!,file])
    return [r.exitCode,r.stdout.toString(),r.stderr.toString()] as const
}
const original=new Map(read(import.meta.dir+"/lot.tsv").trim().split("\n").map(l=>{
    const [,id,,,call]=l.split("\t")
    return [id,call]
}))
original.set("Control","reverse!([1:10;], 1, 4)")
for(const [id,call] of original){
    const [code,,err]=execute("original"+id+".jl",call+"\n")
    if(code!==1||!err.includes("not supported by verne yet"))throw Error(id+" was not refused")
}
console.log("All ten calls and control refused separately")
for(const id of process.argv.slice(2)){
    const args=id==="Control"?Array.from({length:10},(_,i)=>i+1):[...original.get(id)!.matchAll(/\[([0-9, ]+)\]/g)].flatMap(m=>m[1].split(",").map(Number))
    const globals=args.map((x,i)=>"abcdefghij"[i]+" = "+x+"\n").join("")
    const lines=read(id+".jl").trimEnd().split("\n")
    const last=lines.pop()
    const result=id==="Control"?"("+last+", a, b, c, d, e, f, g, h, i, j)":last
    const text=globals+lines.join("\n")+"\nprintln("+result+")\n"
    let want=read("info.tsv").split("\n").find(l=>l.startsWith(id+"\t"))!.split("\t")[3]
    if(id==="Control") want="(1, "+want.slice(1,-1)+")"
    const [code,out,err]=execute("client"+id+".jl",text)
    if(code||out!==want+"\n"||err)throw Error(id+" expected "+want+" got "+JSON.stringify([code,out,err]))
    console.log(id,out.trim())
}
