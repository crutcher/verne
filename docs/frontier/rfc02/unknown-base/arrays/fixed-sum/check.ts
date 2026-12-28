// Rebuild the reference, compare the live installation and check every outcome.
// Always use a fresh scratch project and fresh Julia processes.
import { strict as assert } from "node:assert"
import { copyFileSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"

import { rows } from "./rows/decode"
import { route } from "./node/decode"
import { scalar } from "./scalar/decode"
import { inline } from "./inline/decode"
import { fastsse } from "./fastsse/decode"
import { tail } from "./tail/decode"
import { dual } from "./pair/decode"
import { ends } from "./ends/decode"
import { united } from "./united/decode"

const here = import.meta.dir
const first = resolve(here,"../float-sum")
const previous = resolve(here,"../native-sum")
const exact = resolve(here,"../exact-sum")
const env = { ...process.env, OPENBLAS_NUM_THREADS: "1", JULIA_NUM_GC_THREADS: "1",
    RC2: process.env.RC2!, ANTT: process.env.ANTT!, DEFINITION: "" }
const warm = Bun.argv.includes("--warm")
function run(cwd: string, cmd: string[], log?: string, brief = false) {
    const r = Bun.spawnSync(["nice","-n","19",...cmd],{
        cwd,env,stdout:"pipe",stderr:"pipe",maxBuffer:64*1024*1024,
    })
    const text = (r.stdout.toString()+r.stderr.toString()).trimEnd()
    if (log) writeFileSync(log,text+"\n")
    if (!r.success) {
        console.error(text.slice(-3200))
        throw Error("Failure in "+cmd[0])
    }
    if (!brief && cmd[0]==="./run.sh" && !Bun.argv.includes("--keep")) console.log(text.replace(/^Kept in .*\n/m,""))
    else console.log(brief ? text.split("\n").findLast(s => s.includes("library checked together")) ?? text.slice(-320) : text)
    return text
}
const prep = run(first,["./run.sh","--warm","--keep"])
const dir = prep.match(/^Kept in (.+)$/m)?.[1]
assert(dir)
const project = join(dir,"openbase")
const src = join(project,"src")
env.DEFINITION = join(dir,"definition")

const flags = ["--startup-file=no","--threads=1","-C"]
function add(path: string, file: string) {
    assert(!readdirSync(src).includes(file))
    copyFileSync(join(path,file),join(src,file))
}
for (const name of ["Block","Commute","Foot","Padding","Spin"])
    add(join(previous,"proof"),name+".antt")
add(join(previous,"meaning"),"Trace.antt")
add(exact,"Plan.antt")
for (const name of ["NodeIntel","SerialIntel","EntryIntel"]) add(join(exact,"meaning"),name+".antt")
for (const name of ["Lane","NaN","SerialCode","SerialLoop","Entry"]) add(join(exact,"proof"),name+".antt")
for (const name of ["ScalarImage","EntryImage"]) add(join(exact,"captured"),name+".antt")
for (const path of [here,
    ...["single","bound","scalar","node","plain","program","rows","sse","inline","fastsse","tail","pair","united","ends"].map(k=>join(here,k))])
    for (const file of readdirSync(path).filter(f=>f.endsWith(".antt"))) add(path,file)
function decode(root: string, dest: string) {
    scalar(root,dest)
    route(root,dest)
    rows(root,dest)
    inline(root,dest)
    fastsse(root,dest)
    tail(root,dest)
    dual(root,dest)
    united(root,dest)
    ends(root,dest)
}
decode(here,src)
const modules = readdirSync(src).filter(f=>f.endsWith(".antt") && f!=="Lib.antt").sort()
writeFileSync(join(src,"Lib.antt"),modules.map(f=>"pub mod "+f.slice(0,-5)+"\n").join(""))
function check(cold: boolean, name: string) {
    console.log("Checking",modules.length,"modules",name)
    run(project,[env.ANTT,"check","-j","2","--step-limit","400000000",
        "--memory-limit","3GiB","--process-memory","4GiB",...(cold?["--no-cache"]:[]),"src"],
        join(project,"..",name+".log"),true)
}
// Use the reference builder on rc1 and export the rc2 image separately.
check(false,"rc1-warm")
copyFileSync(join(src,"DWorld.antt"),join(dir,"rc1.antt"))
run(project,[env.RC2,"-O1",...flags,"x86-64",join(first,"image.jl")],join(dir,"rc2-image.log"),true)
check(false,"rc2-warm")
const same = (x:string,y:string) => assert(readFileSync(x).equals(readFileSync(y)),x+" differs from "+y)
for (const order of ["direct","dynamic"]) {
    for (const cpu of ["x86-64","native"]) {
        const name = join(dir,order,cpu)
        run(here,[env.RC2,"-O2",...flags,cpu,"verify.jl",cpu,name,order],name+".log")
        for (const file of ["Float64.bin","Float32.bin"])
            same(join(dir,"direct","x86-64",file),join(name,file))
    }
    decode(join(dir,order),project)
    for (const file of ["FrontImage","ChainImage","RowImage","RouteImage","HeadImage","InlineImage","FastSSEImage","TailImage","RepairImage","DualImage","UnitedImage","EndImage"])
        same(join(src,file+".antt"),join(project,file+".antt"))
}

let reference = ""
for (const target of ["x86-64","native","min"]) {
    const modes = target==="min" ? ["--compile=min"] : ["-C",target]
    const output = run(here,[env.RC2,"-O2",...flags.slice(0,2),...modes,"fixed_sum.jl"],
        join(dir,"demo-"+target+".log"))
    const fingerprint = output.split("\n").filter(s=>s.startsWith("words ")||s.includes(" #3436 "))
    assert.equal(fingerprint.length,4)
    if (!reference) reference=fingerprint.join("\n")
    assert.equal(reference,fingerprint.join("\n"))
}
if (!warm) check(true,"rc2-cold")
console.log("FastSum.exact, PlainBits.fusion, Consequence.binary32 and binary64 checked. Both caller orders matched.")
