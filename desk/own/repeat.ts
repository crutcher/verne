// Timings include reading the closed code and state, calls of view,
// printing and teardown. Rotate the order to spread out host contention.
import {readFileSync,appendFileSync} from "node:fs"
import {Player} from "../../docs/frontier/rfc02/one-evaluator/play"
import {cases as ten,budget as cap,fuel} from "./time"
const [file,rounds,...stages]=process.argv.slice(2)
const cases=process.env.PROGRAMS?.split(",")??ten
const budget=Number(process.env.PREFIX??cap)
const W=process.env.EVAL_WORK!
const transcript=new Map<string,Buffer>()
for(let r=0;r<Number(rounds);r++){
  for(const stage of (r%2?[...stages].reverse():stages)){
    const p=readFileSync(W+"/"+stage+".path","utf8").trim()
    const a=new Player(W+"/"+stage,p+"/work/step",p+"/work/see")
    const save=a.g.data.length
    let cpu=0,wall=0,moves=0
    for(const id of cases){
      const v=a.g.read(W+"/shared/"+id)
      if(v.kind!=="V")throw Error(id)
      const input=Buffer.from(a.g.input([[budget,fuel,a.step,a.see,v.n,a.quiet,0].join(" ")]))
      const start=performance.now()
      const result=Bun.spawnSync(["/usr/bin/time","-f","%U %S",a.driver],{stdin:input,timeout:120000})
      const seconds=(performance.now()-start)/1000
      const [user,system]=result.stderr.toString().trim().split(" ").map(Number)
      const used=user+system
      if(!result.success||!Number.isFinite(used))throw Error(id+" "+result.stderr.toString())
      const n=Number(result.stdout.toString().split(" ")[0])
      if(!n||n>budget||transcript.has(id)&&!transcript.get(id)!.equals(result.stdout))throw Error(id)
      transcript.set(id,result.stdout)
      appendFileSync(W+"/"+file,[stage,r,id,n,used.toFixed(2),seconds.toFixed(6)].join("\t")+"\n")
      for(const row of a.g.data.splice(save))a.g.pool.delete("V"+row)
      moves+=n
      cpu+=used
      wall+=seconds
    }
    console.log(stage,r,moves,Math.round(cpu*1e6/moves),Math.round(wall*1e6/moves))
  }
}
