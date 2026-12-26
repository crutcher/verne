// Each worker owns one slice of a sorted manifest. A completed run is
// never replaced. To retry a timeout, give the attempt a fresh directory.
import {mkdirSync,readFileSync,writeFileSync,existsSync,renameSync} from "node:fs"
import {Player} from "../../docs/frontier/rfc02/one-evaluator/play"
const W=process.env.EVAL_WORK!
const [stage,attempt,limit,manifest,slot="0",workers="1"]=process.argv.slice(2)
const read=(p:string)=>readFileSync(W+"/"+p,"utf8")
const p=read(stage+".path").trim()
const player=new Player(W+"/"+stage,p+"/work/step",p+"/work/see")
const save=player.g.data.length
const dest=W+"/"+attempt
mkdirSync(dest,{recursive:true})
const ids=read(manifest).trim().split(/\s+/)
for(const [j,id] of ids.entries()){
  if(!id||j%Number(workers)!==Number(slot))continue
  const file=dest+"/"+id+".json"
  if(existsSync(file))continue
  const a=JSON.parse(read("answers/"+id+".json"))
  const start=performance.now()
  let result
  try {
    process.env.TIMEOUT_MS=String(Number(limit)*1000)
    result=player.play(W+"/shared/"+id,1000000,2000000000,a.hints)
  } catch(e){
    result={reason:String(e).split("\n")[0].slice(0,160)}
  }
  const wall=(performance.now()-start)/1000
  const record={id,stage,limit:Number(limit),wall,...result}
  writeFileSync(file+".tmp",JSON.stringify(record))
  renameSync(file+".tmp",file)
  console.log(id,a.moves,result.moves,result.reason,wall.toFixed(2),result.end)
  for(const row of player.g.data.splice(save))player.g.pool.delete("V"+row)
}
