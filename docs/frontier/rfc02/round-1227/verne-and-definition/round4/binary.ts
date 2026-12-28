// Reference grading is a separate test. The proof does not use any of this.
import {readFileSync,writeFileSync} from "node:fs"
import {resolve} from "node:path"
const [yard,dir]=process.argv.slice(2).map(x=>resolve(x))
const verne=yard+"/../main-pace/verne-head"
const read=(f:string)=>readFileSync(f,"utf8")
const ids=read(dir+"/selected.tsv").trim().split("\n").map(x=>x.split("\t")[0])
const run=(f:string)=>Bun.spawnSync(["timeout","-k","1","8s",verne,dir+"/"+f],{cwd:dir})
const passed=[]
for(const id of ids){
    const parts=read(yard+"/in/"+id+".in").split("\n\x01\n").filter(Boolean)
    writeFileSync(dir+"/"+id+".plain.jl",parts.join("\n")+"\n")
    if(read(dir+"/in-plain/"+id+".in")!==read(dir+"/"+id+".plain.jl"))throw Error("Plain file changed "+id)
    const display=run("in-show/"+id+".in")
    if(display.stdout.length||display.exitCode!==1||!display.stderr.includes("not supported by verne yet")){
        console.log(id,"display file did not refuse",display.exitCode,display.stderr.toString().slice(0,120));continue
    }
    const original=run(id+".plain.jl")
    if(original.stdout.length||original.exitCode!==1||!original.stderr.includes("not supported by verne yet")){
        console.log(id,"original did not refuse",original.exitCode,original.stderr.toString().slice(0,120));continue
    }
    const r=run(id+".jl")
    const ref=JSON.parse(read(yard+"/rc1/"+id+".json"))[0]
    if(!r.success||r.stderr.length||ref.status!==0||ref.err||!r.stdout.equals(Buffer.from(ref.out))){
        console.log(id,"miss",r.exitCode,JSON.stringify(r.stdout.toString()),r.stderr.toString().slice(0,140));continue
    }
    console.log(id,"ok",r.stdout.toString().trim().replaceAll("\n"," "))
    passed.push(id)
}
console.log(passed.length,"of",ids.length,"matched")
if(passed.length!==ids.length)process.exitCode=1
const body=read(import.meta.dir+"/vectors.jl")
const low="-9223372036854775808", high="9223372036854775807"
const tuple=(xs:string[])=>xs.length?"("+xs.join(", ")+",)":"()"
const tests=[
    [[],[]],[["1"],["1"]],[["1","2"],["1","2"]],[["2","2"],["1","2"]],
    [["1","1"],["1","2"]],[[low,high],[low,high]],[[low,"0"],[high,"0"]],
    [Array(8).fill("-3"),[...Array(7).fill("-3"),"0"]],
    [Array(17).fill("1"),Array(17).fill("1")]]
for(const [xs,ys] of tests){
    const a=tuple(xs), b=tuple(ys)
    writeFileSync(dir+"/vectors.jl",`a = (1, ${a})\nb = (2, ${b})\n`+body)
    const r=run("vectors.jl")
    if(!r.success||r.stderr.length||r.stdout.toString()!==`${a===b}\nfalse\ntrue\n`)
        throw Error("Vector example failed "+[a,b]+" "+r.stderr.toString().slice(0,140))
}
console.log(tests.length,"vector examples matched")
// A late refusal can already have sent output. Retrying would duplicate it.
const early=run("in-show/D0011.in")
if(early.exitCode!==1||!early.stderr.includes("not supported by verne yet")||early.stdout.toString()!=="5\n")
    throw Error("Check D0011")
console.log("D0011 printed 5 before refusing")
// Exercise each closed installation that src/Pairs.antt certified.
for (const [i,want] of ["true","false","false"].entries()){
    const r=run("pair"+i+".jl")
    if(!r.success||r.stderr.length||r.stdout.toString()!==want+"\nfalse\ntrue\n")throw Error("pair"+i)
}
console.log("Three installations matched")
