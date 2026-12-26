// Count's print, pack and evaluation stages, with a report that also gives
// the final sight and the positions of host replies. No private checker cache.
import {existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync, renameSync} from "node:fs"
import {resolve} from "node:path"
import {print,rootOf} from "../../docs/frontier/rfc02/evaluator/core"
import {project, evaluator} from "../../docs/frontier/rfc02/evaluator/find"
import {pack} from "../../docs/frontier/rfc02/evaluator/pack"
import {evaluate} from "../../docs/frontier/rfc02/evaluator/evaluate"
import {parse,said,wanted,judge,type Value} from "../../docs/frontier/rfc02/evaluator/answer"
const W=process.env.EVAL_WORK!, images=W+"/project/src", answers=W+"/answers"
const M=W+(process.env.EXTRA_PRINT==="1"?"/reference-extra":"/reference"), folder=M+"/packed"
for (const d of [M+"/src",folder,answers]) mkdirSync(d,{recursive:true})
const read=(f:string)=>readFileSync(f,"utf8")
const words=(x:Value)=>{
  const out:number[]=[]
  while(typeof x!=="string"&&x.args.length===2) {
    const n=Number(x.args[0])
    if(!Number.isInteger(n)||n<0||n>255)throw Error("bad byte")
    out.push(n)
    x=x.args[1]
  }
  if(typeof x==="string"||!x.ctor.endsWith(".[]"))throw Error("bad list")
  return Buffer.from(out).toString()
}
const sight=(x:Value)=>{
  if(typeof x==="string")throw Error("missing sight")
  const y=x.args[0]
  if(!x.ctor.endsWith(".ended")||typeof y==="string")return "waits"
  if(y.ctor.endsWith(".fell"))return "fell "+words(y.args[0])
  if(y.ctor.endsWith(".left"))return "left "+y.args[0]
  if(y.ctor.endsWith(".came_back"))return "came_back"
  const stop=y.args[0]
  if(typeof stop==="string"||!y.ctor.endsWith(".stopped"))throw Error("bad ending")
  return "stopped "+stop.ctor.split(".").at(-1)+" "+JSON.stringify(words(stop.args[0]))
}
const hints=(x:Value)=>{
  const out:string[]=[]
  while(typeof x!=="string" && x.args.length===2){
    const h=x.args[0]
    if(typeof h==="string"||h.args.length!==3)throw Error("bad log entry")
    out.push("("+h.args.join(", ")+")")
    x=x.args[1]
  }
  if(typeof x==="string"||!x.ctor.endsWith(".[]"))throw Error("bad log")
  return out.reverse().join(" ")
}
function observed(s:string){
  const intro=`abbrev Replies : Type 0
Replies = List (ℕ × ℕ × ℕ)

abbrev reply : ℕ → Datum → ℕ × ℕ × ℕ
reply n (number x) = (1000000 - suc n, 0, x)
reply n (bytes x) = (1000000 - suc n, 1, len x)

`
  return s.replace("use ℕ, suc, zero", "use ℕ, suc, zero, ◌-◌")
    .replace("from julia.Meaning use view","from julia.Meaning use view, Sight, waits")
    .replace("abbrev play : ℕ",intro+"abbrev play : Replies → ℕ")
    .replaceAll("List Text × State","List Text × State × Replies")
    .replace("play zero k","play log zero k").replace("play (suc n) k","play log (suc n) k")
    .replaceAll("out, err, s)","out, err, s, log)")
    .replace("let after =", "let moreReplies = reply n (host k q) ∷ log in let after =")
    .replaceAll("play n (suc k)", "play moreReplies n (suc k)")
    .replace("play n k out", "play log n k out")
    .replace("play 1000000","play [] 1000000")
    .replace("Option Ending × Text × Text","Option Ending × Text × Text × Sight × Replies")
    .replace("(0, 0, none, [], [])","(0, 0, none, [], [], waits [], [])")
    .replace("told (n, o, e, s)","told (n, o, e, s, log)")
    .replaceAll("all_said e [])", "all_said e [], view s, log)")
    .replace("same (all_said e [], view s, log) err", "same (all_said e []) err")
}
const ids=process.argv.slice(2)
const programs=ids.map(id=>({id,image:id,term:"answer"}))
const modules=["Batch"]
writeFileSync(M+"/antt-project.json", project("many",{julia:resolve("docs/frontier/rfc02/definition")}))
for(const id of ids){
  const f=id+"Image.antt"
  if(!existsSync(M+"/src/"+f))symlinkSync(images+"/"+f,M+"/src/"+f)
  const runner="Run"+id+".antt"
  writeFileSync(M+"/src/"+runner,observed(read(images+"/"+runner)))
  modules.push(id+"Image","Run"+id)
}
writeFileSync(M+"/src/Lib.antt",modules.map(m=>"pub mod "+m+"\n").join(""))
print(process.env.ANTT!,M,folder,programs)
for(const p of programs){
  const {id}=p, file=folder+"/"+id
  const start=performance.now()
  pack(file+".core",rootOf(p),file+".pack",folder+"/shared.core")
  const {wire,ns}=evaluate(evaluator(),[file+".pack","--disable=0"],180)
  const a=parse(wire,JSON.parse(read(file+".pack.json")).ctors)
  if(typeof a==="string"||a.args.length!==7)throw Error(id+" expected extra fields")
  const s=said({ctor:"#record:0,1,2,3,4",args:a.args.slice(0,5)})
  const want=wanted(read(images+"/Run"+id+".antt"),read(images+"/"+id+"Image.antt"),"answer")
  const answer={id,...judge(s,want),end:sight(a.args[5]),out:s.out.toString("hex"),err:s.err.toString("hex"),
    hints:hints(a.args[6]),ns,wall:(performance.now()-start)/1000}
  console.log(id,answer.verdict,answer.moves,answer.end,answer.hints.length)
  const path=answers+"/"+id+".json"
  writeFileSync(path+".tmp",JSON.stringify(answer))
  renameSync(path+".tmp",path)
}
