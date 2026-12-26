// Compare the instrumented replay to the plain executable. Clocks and
// slot counts are used only for diagnosis, never for a claimed speedup.
import {readFileSync} from "node:fs"
import {Player} from "../../docs/frontier/rfc02/one-evaluator/play"
import {natives} from "../../docs/frontier/rfc02/one-evaluator/graph"
import {cases,budget,fuel} from "./time"
const W=process.env.EVAL_WORK!
const [stage]=process.argv.slice(2)
const programs=process.env.PROGRAMS?.split(",")??cases
const limit=Number(process.env.PREFIX??budget)
const labels=[...natives,"driver"]
const p=readFileSync(W+"/"+stage+".path","utf8").trim()
const a=new Player(W+"/"+stage,p+"/work/step",p+"/work/see")
const save=a.g.data.length
console.log("id\tmoves\tnative\tcalls\tanswers\telapsed_ns")
for(const id of programs){
  const state=a.g.read(W+"/shared/"+id)
  if(state.kind!=="V")throw Error(id)
  const input=Buffer.from(a.g.input([[limit,fuel,a.step,a.see,state.n,a.quiet,0].join(" ")]))
  function run(driver:string){
    const r=Bun.spawnSync([driver],{stdin:input,timeout:180000,maxBuffer:128*1024*1024})
    if(!r.success)throw Error(id+" "+r.stderr.toString().slice(-256))
    return r
  }
  const r=run(W+"/meter/run")
  if(!r.stdout.equals(run(a.driver).stdout))throw Error(id+" transcript mismatch")
  const moves=Number(r.stdout.toString().split(" ")[0])
  const slots=labels.map(()=>[0,0,0])
  for(const line of r.stderr.toString().trim().split("\n")){
    const [i,n,h,ns]=line.split(" ").map(Number)
    if(!slots[i]||!Number.isFinite(ns)||h>n)throw Error(line)
    slots[i][0]+=n
    slots[i][1]+=h
    slots[i][2]+=ns
  }
  if(slots.at(-1)![0]!==2*moves+1)throw Error(id+" driver calls")
  slots.forEach((row,i)=>console.log([id,moves,labels[i],...row].join("\t")))
  for(const row of a.g.data.splice(save))a.g.pool.delete("V"+row)
}
