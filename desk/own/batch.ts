// Repeat a request against the same tables in a single driver process.
// Each record starts with fresh fuel, a fresh cache and the original state.
import {readFileSync} from "node:fs"
import {Player} from "../../docs/frontier/rfc02/one-evaluator/play"
import {cases,budget,fuel} from "./time"

const W=process.env.EVAL_WORK!
const [stage,number="5"]=process.argv.slice(2)
const count=Number(number)
const path=readFileSync(W+"/"+stage+".path","utf8").trim()
const a=new Player(W+"/"+stage,path+"/work/step",path+"/work/see")
const initial=a.g.data.length
console.log("stage\tid\tpass\trepeats\tmoves\tcpu_s\telapsed_s")
for(const id of cases){
  const v=a.g.read(W+"/shared/"+id)
  if(v.kind!=="V")throw Error(id)
  const request=[budget,fuel,a.step,a.see,v.n,a.quiet,0].join(" ")
  const once=Bun.spawnSync([a.driver],{stdin:Buffer.from(a.g.input([request])),timeout:120000})
  if(!once.success)throw Error(id)
  const expected=Buffer.concat(Array(count).fill(once.stdout))
  const moves=Number(once.stdout.toString().split(" ")[0])*count
  const input=Buffer.from(a.g.input(Array(count).fill(request)))
  for(let trial=0;trial<3;trial++){
    const start=performance.now()
    const p=Bun.spawnSync(["/usr/bin/time","-f","%U %S",a.driver],{stdin:input,timeout:240000})
    const elapsed=(performance.now()-start)/1000
    if(!p.success||!p.stdout.equals(expected))throw Error(id+" repeated transcripts")
    const [u,s]=p.stderr.toString().trim().split(" ").map(Number)
    if(!Number.isFinite(u+s))throw Error(id+" timing")
    console.log([stage,id,trial,count,moves,(u+s).toFixed(2),elapsed.toFixed(6)].join("\t"))
  }
  for(const row of a.g.data.splice(initial))a.g.pool.delete("V"+row)
}
