// Check that the queue, both right sets and the recorded attempts agree.
// With --save require a final decision for every program.
import {readFileSync,writeFileSync} from "node:fs"
const [file,option]=process.argv.slice(2)
const save=option==="--save"
const prefix=process.env.EVAL_WORK!+"/"+file
function table(suffix:string){
  const data=readFileSync(prefix+suffix+".tsv","utf8").trimEnd().split("\n").map(line=>line.split("\t"))
  if(data.some(x=>x.length!==data[0].length))throw Error("Inconsistent columns in "+suffix)
  return data
}
const [head,...all]=table("")
const [runs,...attempts]=table("-runs")
const [answers,...refs]=table("-answers")
if(all.length!==1163||new Set(all.map(row=>row[0])).size!==1163)throw Error("Incomplete corpus")
const selected=all.filter(row=>row[1]==="right"||row[2]==="right")
const complete=selected.filter(row=>row[7]==="match"||row[7]==="check")
const rest=selected.filter(row=>!complete.includes(row))
const timing=complete.filter(row=>row[4]==="give")
const byId=new Map(refs.map(row=>[row[0],row]))
for(const row of all){
  const [id,old,fresh,moves,stage,limit,elapsed,outcome]=row
  const tried=attempts.filter(x=>x[0]===id)
  const ref=byId.get(id)
  if(save&&["no answer","not exported","export failed"].includes(fresh))throw Error(id+" "+fresh)
  if(!selected.includes(row)){
    if(tried.length||ref||save&&outcome!=="outside")throw Error(id+" unexpected inclusion")
    continue
  }
  if(save&&(!ref||!tried.length))throw Error(id+" missing answer or attempt")
  const over=tried.filter(x=>x[7]==="over")
  if(complete.includes(row)!==(over.length>0))throw Error(id+" bad completion")
  if(over.length){
    const first=over[0]
    if(first[2]!==stage||first[3]!==limit||first[4]!==elapsed||row[14]!==moves)throw Error(id+" first result")
    if(!ref||row[9]!=="ok"||row[8]!==ref[1]||moves!==ref[2]||row.slice(10,13).join()!==ref.slice(5,8).join())throw Error(id+" observation")
  }
}
for(const [name,rows] of Object.entries({
    previous:all.filter(row=>row[1]==="right"),fresh:all.filter(row=>row[2]==="right"),
    eligible:selected,complete,remaining:rest,
    previousComplete:complete.filter(row=>row[1]==="right"),freshComplete:complete.filter(row=>row[2]==="right"),
    match:complete.filter(row=>row[7]==="match"),give:timing})){
  const sum=(i:number)=>rows.reduce((a,x)=>a+Number(x[i]),0)
  console.log(name,rows.length,sum(3),Number.isFinite(sum(6))?sum(6).toFixed(2):"-")
}
console.log(attempts.length,"attempts",refs.length,"references")
if(save){
  if(byId.size!==selected.length||refs.length!==selected.length)throw Error("Reference set")
  for(const [name,data] of Object.entries({CORPUS:[head,...all],UNFINISHED:[head,...rest],RUNS:[runs,...attempts],ANSWERS:[answers,...refs]})){
    writeFileSync("desk/out/"+name+".tsv",data.map(row=>row.join("\t")+"\n").join(""))
  }
}
