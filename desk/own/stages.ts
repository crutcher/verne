// Regenerate the comparison tables. Count lines of the local AnTT law
// and the Rattle loop invariant. The model, implementation and shared
// combinators are separate. Phase names also identify the scratch files.
import {readFileSync,writeFileSync} from "node:fs"
import {cases} from "./time"
const W=process.env.EVAL_WORK!
const read=(name:string)=>readFileSync(name,"utf8")
const out=(name:string,rows:(number|string)[][])=>writeFileSync("desk/out/"+name+".tsv",rows.map(row=>row.join("\t")+"\n").join(""))
const D="docs/frontier/rfc02/one-evaluator/"
const inv=read(D+"proofs/Invariants.antt")
const count=(s:string)=>s.split("\n").filter(l=>l.trim()&&!l.trim().startsWith("--")).length
function law(spec:string):number{
  if(!spec)return 0
  if(spec.includes("+"))return spec.split("+").reduce((sum,name)=>sum+law(name),0)
  const [key,l,h]=spec.split(":")
  const [dir,name]=key.includes("/")?key.split("/"):["terms",key]
  const source=read(D+dir+(dir==="gen"?"/":"/src/")+name+".antt").split("\n")
  if(name==="Take"&&!l)source.splice(26,15)
  return count(source.slice(Number(l??1)-1,h?Number(h):undefined).join("\n"))
}
function loops(names:string){
  if(!names)return 0
  return names.split(" ").reduce((total,name)=>{
    if(name.endsWith("-size"))return total+count(inv.split("abbrev pub "+name+" {")[1].split("\n\n")[0])
    const source=inv.split("abbrev pub "+name+" {")[1]
    if(!source)throw Error(name)
    return total+count(source.split("\n\n")[0])
  },0)
}
const stages=[
  ["port","original"],
  ["nth","Lists.nth","Index:55","lookup"],
  ["get","Maps.get","Map","same_key fetch"],
  ["signature","Choice.first_in","First","first_in"],
  ["same","Lists.same","Strings","same_text"],
  ["take","Lists.upto","Take","covers"],
  ["lazy","keep recursive calls delayed"],
  ["namesonly","Globals.own","gen/Events:1:132","latest"],
  ["events","Choice.removed","gen/Events:133","retained"],
  ["typesonly","Types.same_ty on names","Names:1:44"],
  ["values","Types.same_val","Names:45"],
  ["join","Lists.join","Append:1:27","append rebuild"],
  ["locals","variable access","Local:1:41","slot"],
  ["combo","application and closed terms","Sound:169"],
  ["marks","Types.same_ty on prefixes","Shapes:1:43+Vars:49"],
  ["contains","Types.has_ty","Shapes:44:68","contains_ty"],
  ["alike","Types.alike","Shapes:69:80"],
  ["shapes","Types.members","Shapes:81"],
  ["another","Choice.another","gen/Another:1:68+gen/Another:86:90+gen/Another:94","kind_at"],
  ["memo","Choice.choose replay","machine/Cache:1:18+machine/Cache:24:27+machine/Cache:53:128+Memo:1:17","measure find empty"],
  ["cut","Lists.upto proper prefixes","Take:27:41","shorter"],
  ["sift","Choice.candidates","gen/Filter:1:17+gen/Filter:20:53+gen/Filter:56+gen/Sift:1:63+gen/Sift:69:72+gen/Sift:74","sift"],
  ["args","Types.same_ty arguments","Args:1:50+Args:78:121+Args:124","arguments"],
  ["binders","variables and calls in generated matches","Local:43"],
  ["children","delay recursive fields","History:69:85"],
  ["lengths","Lists.len","Cells:1:25","count_cells"],
  ["cells","Types.given","Cells:27","given"],
  ["varargs","Types.same_ty variables and argument tags","Vars:1:47+Args:52:77+Args:122:123"],
  ["used","Globals.used_by","gen/Imports:1:54","used_by"],
  ["exports","Globals.exported","gen/Imports:55","exported"],
  ["effect","share the closed bind operator"],
  ["orderkey","Maps.side","Order","rank"],
  ["putmap","Maps.put","Put","put"],
  ["free","Types.any_free","Ground:1:95"],
  ["ground","Choice.tight","Ground:96"],
  ["super","Types.super_of nested replay","machine/Cache:19:23+machine/Cache:130+Memo:19"],
  ["below","share closed subtyping operators"],
  ["standard","List append in the standard library","Append:29"],
  ["kinds","Choice.another on singleton type objects","gen/Another:70:84+gen/Another:91:93+gen/Filter:18:19+gen/Filter:54:55+gen/Sift:64:68+gen/Sift:73:73"],
  ["atomic","immediate operands","Sound:31:44+Sound:47:81+machine/Cache:28:52"],
  ["seek","walk consecutive split arms","Sound:148:158","seek"],
  ["table","index the declaration kinds in each scan","machine/Kinds","index_kinds"],
  ["sequence","immediate sequence results","Sound:82:92"],
  ["ways","delay alternative answers"],
  ["union","Types.union_of","Unions","collapse-size"],
  ["closed","immediate closed lambdas and literals","Sound:45:46+Sound:182:182"],
  ["give","Verbs.bind on give","gen/Give"],
]
const files=process.argv.slice(2)
const data=files.flatMap(f=>read(W+"/"+f).trim().split("\n").map(l=>l.split("\t")))
const table:(string|number)[][]=[["stage","change","ticks","saved","cpu_us_per_move","wall_us_per_move","law_lines","loop_lines","law"]]
const per:(string|number)[][]=[["id","family","moves","before_cpu_us","after_cpu_us","before_wall_us","after_wall_us"]]
const families=["subtyping","field types","division","no method","scope","strings","ambiguity","documentation","arrays","blocks"]
function times(stage:string,id?:string){
  const rows=data.filter(row=>row[0]===stage&&(!id||row[2]===id))
  const samples=[0,1,2].map(r=>{
    const xs=rows.filter(row=>Number(row[1])===r)
    const sum=(i:number)=>xs.reduce((s,row)=>s+Number(row[i]),0)
    if(xs.length!==(id?1:cases.length)||new Set(xs.map(x=>x[2])).size!==xs.length)throw Error(stage+" pass "+r)
    return [sum(3),sum(4)*1e6/sum(3),sum(5)*1e6/sum(3)]
  })
  return samples[0].map((_,j)=>Math.round(samples.map(x=>x[j]).sort((a,b)=>a-b)[1]))
}
let previous=0,after="port"
for(const [stage,task,spec="",names=""] of stages){
  if(!data.some(row=>row[0]===stage))break
  after=stage
  const ticks=read(W+"/"+stage+".ticks").trim().split("\n").slice(1).reduce((s,row)=>s+Number(row.split("\t")[1]),0)
  const [n,cpu,wall]=times(stage)
  if(n!==851)throw Error(stage+" moves")
  table.push([stage,task,ticks,previous?previous-ticks:"-",cpu,wall,law(spec),loops(names),spec||"-"])
  previous=ticks
}
for(const [i,id] of cases.entries()){
  const [n,c,w]=times("port",id),[m,d,t]=times(after,id)
  if(n!==m)throw Error(id)
  per.push([id,families[i],m,c,d,w,t])
}
out("STAGES",table)
out("FAMILIES",per)
writeFileSync("desk/out/AFTER.tsv",read(W+"/"+after+".ticks"))
console.log(after,previous)

// Preserve the three samples behind every median. Give the two rankings
// side by side so a change of leader is visible without matching names.
const kept=new Set(table.slice(1).map(row=>row[0]))
out("TIMINGS",[["stage","pass","id","moves","cpu_s","wall_s"],...data.filter(row=>kept.has(row[0]))])
const top=(file:string)=>read("desk/out/"+file+".tsv").trim().split("\n").slice(1,21).map(line=>line.split("\t").slice(0,2))
const a=top("BEFORE"),b=top("AFTER")
out("TOP",[["rank","before","ticks_before","after","ticks_after"],...a.map((row,i)=>[i+1,...row,...b[i]])])
