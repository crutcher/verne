// Aggregate separate processes to avoid reporting a lucky batch.
import {strict as assert} from "node:assert"

for(const cpu of ["native","x86-64"]){
    const values=new Map<string,number[]>()
    for(let pass=0;pass<5;pass++){
        const r=Bun.spawnSync(["nice","-n","19",process.env.RC2 || "julia","-O2","--startup-file=no",
            "--threads=1","-C",cpu,"neighbors.jl"],{cwd:import.meta.dir,stdout:"pipe",stderr:"inherit",
            env:{...process.env,OPENBLAS_NUM_THREADS:"1",JULIA_NUM_GC_THREADS:"1"}})
        assert(r.success)
        for(const line of r.stdout.toString().trim().split("\n")){
            const [type,group,n,ratio]=line.split(" ")
            const key=[type,group,n].join(" ")
            if(!values.has(key)) values.set(key,[])
            values.get(key)!.push(Number(ratio))
        }
    }
    for(const type of ["Float64","Float32"]) for(const group of [1,2]){
        const label=type+" "+group+" "
        const data:Array<[number,number]>=[]
        for (const [key,xs] of values){
            assert.equal(xs.length,5)
            xs.sort((x,y)=>x-y)
            if(key.startsWith(label)&&!key.endsWith("mix")) data.push([xs[2],Number(key.split(" ")[2])])
        }
        data.sort(([x],[y])=>x-y)
        assert.equal(data.length,group===1?112:78)
        const last=data.at(-1)!
        for (const [ratio,n] of data) console.log(cpu,type,group,n,ratio.toFixed(6))
        console.log(cpu,type,group,"n",data.length,"upperMedian",data[data.length/2][0].toFixed(3),
            "max",last[0].toFixed(3),"at",last[1],"over 1.05",data.filter(([x])=>x>1.05).length,
            "mixed",values.get(label+"mix")![2].toFixed(3))
    }
}
