// Median of per-process ratios, to reduce the effect of frequency
// changes and cache traffic on this shared machine.
import { strict as assert } from "node:assert"
import { join } from "node:path"
import { readFileSync } from "node:fs"

const samples = new Map<string,number[][]>()
let words:string | undefined
for (let trial=1;trial<=5;trial++) for (const cpu of ["native","x86-64"]) {
    let text = ""
    if (Bun.argv[2]) text = readFileSync(join(Bun.argv[2],cpu+"-"+trial),"utf8")
    else {
        const r = Bun.spawnSync(["nice","-n","19",process.env.RC2 || "julia","-O2","--startup-file=no",
            "--threads=1","-C",cpu,"fixed_sum.jl"],{cwd:import.meta.dir,stdout:"pipe",stderr:"inherit",
            env:{...process.env,OPENBLAS_NUM_THREADS:"1",JULIA_NUM_GC_THREADS:"1"}})
        assert(r.success)
        text = r.stdout.toString()
    }
    const fingerprint = text.split("\n").filter(s=>s.startsWith("words ")||s.includes(" #3436 ")).join("\n")
    if (!words) words=fingerprint
    assert(fingerprint && fingerprint===words)
    let label=""
    function put(key:string,values:number[]) {
        if (!samples.has(key)) samples.set(key,values.map(()=>[]))
        const series=samples.get(key)!
        for (const [i,x] of values.entries()) series[i].push(x)
    }
    for (const line of text.split("\n")) {
        if (line.includes("thread ns/word")) label=cpu+" "+line.split(" ")[0]
        if (/^\d/.test(line)) {
            const [n,b,f,r]=line.split(/\s+/).map(Number)
            put(label+" "+n,[b,f,r])
        }
        if (line.startsWith("abs at")) {
            const [b,f,g,h]=JSON.parse(line.slice(line.indexOf("[")))
            put(label+" abs-map",[b,f,f/b])
            put(label+" abs-gen",[g,h,h/g])
        }
    }
}
console.log("rc2 -O2   median thread ns/word, median fixed/Base, min..max ratio, five fresh processes")
for (const [key,[base,fixed,ratio]] of samples) {
    for (const series of [base,fixed,ratio]) {
        assert.equal(series.length,5)
        series.sort((x,y)=>x-y)
    }
    console.log(key.padEnd(24),...[base[2],fixed[2],ratio[2],ratio[0],ratio[4]].map(n=>n.toFixed(4).padStart(8)))
}
