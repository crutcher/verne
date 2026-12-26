// Workers reading a common queue claim one ID at a time. A finished
// attempt is never replaced. To retry use another directory.
import {mkdirSync,readFileSync,writeFileSync,existsSync,renameSync} from "node:fs"
import {Player} from "../../docs/frontier/rfc02/one-evaluator/play"
const W=process.env.EVAL_WORK!
const [stage,attempt,limit,manifest,slot="0",workers="1"]=process.argv.slice(2)
const read=(p:string)=>readFileSync(W+"/"+p,"utf8")
const p=read(stage+".path").trim()
const player=new Player(W+"/"+stage,p+"/work/step",p+"/work/see")
const save=player.g.data.length
const dest=W+"/"+attempt
const fuel=Number(process.env.FUEL??2000000000)
mkdirSync(dest,{recursive:true})
mkdirSync(dest+"/claims",{recursive:true})
const ids=read(manifest).trim().split(/\s+/)
for(const [j,id] of ids.entries()){
  if(!id||j%Number(workers)!==Number(slot))continue
  if(existsSync(dest+"/pause"))break
  const file=dest+"/"+id+".json"
  if(existsSync(file))continue
  try { mkdirSync(dest+"/claims/"+id) }
  catch(e:any){if(e.code==="EEXIST")continue; throw e}
  const a=JSON.parse(read("answers/"+id+".json"))
  const start=performance.now()
  let result
  const seconds=limit.startsWith("@")?Number(read(limit.slice(1))):Number(limit)
  if(!Number.isFinite(seconds)||seconds<=0)throw Error("Invalid limit")
  try {
    result=player.play(W+"/shared/"+id,1000000,fuel,a.hints,seconds)
  } catch(e){
    result={reason:String(e).split("\n")[0].slice(0,160)}
  }
  const wall=(performance.now()-start)/1000
  const record={id,stage,limit:seconds,fuel,wall,...result}
  writeFileSync(file+".tmp",JSON.stringify(record))
  renameSync(file+".tmp",file)
  console.log(id,a.moves,result.moves,result.reason,wall.toFixed(2),result.end)
  for(const row of player.g.data.splice(save))player.g.pool.delete("V"+row)
}
