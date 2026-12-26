// Time only the checked driver, including wire I/O and observation. Use
// an identical move bound for the independent instruction count.
import {readFileSync,writeFileSync} from "node:fs"
import {Player} from "../../docs/frontier/rfc02/one-evaluator/play"
const dir = process.env.EVAL_WORK!
export const cases = "C171,C053,C007,C071,C123,C145,C106,D0842,U002,C006".split(",")
export const budget = 100, fuel = 2000000000
if (import.meta.main) {
  const [stage] = process.argv.slice(2)
  const p = readFileSync(dir+"/"+stage+".path","utf8").trim()
  const player = new Player(dir+"/"+stage,p+"/work/step",p+"/work/see")
  const results = []
  for(const id of cases) {
    const save = player.g.data.length
    const result = player.play(dir+"/shared/"+id,budget,fuel)
    if(result.requests || !["over","budget"].includes(result.reason)) throw Error(id+" "+JSON.stringify(result))
    results.push({id,...result})
    console.log(id,result.moves,Math.round(1e6*result.seconds/result.moves),result.end)
    for(const row of player.g.data.splice(save))player.g.pool.delete("V"+row)
  }
  writeFileSync(dir+"/"+stage+".times",JSON.stringify(results))
}
