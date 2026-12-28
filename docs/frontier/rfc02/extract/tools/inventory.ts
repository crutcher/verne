// Report the first obstruction. There can be others behind it.
// The frozen first-pass flags are observations, never compiler inputs.
import {writeFileSync} from "node:fs"
import {root,source,read,type Primitive} from "./source"
import {workers} from "./effects"

const draw=read(root+"/tools/lot.tsv").trim().split("\n").map(line=>line.split("\t"))
export const lot=draw.map(([k])=>k)
function table(path:string,rows:string[][]){
  if(rows.some(line=>line.length!==rows[0].length))throw Error("ragged table "+path)
  writeFileSync(root+"/"+path,rows.map(r=>r.map(s=>s.replace(/\s+/g," ")).join("\t")).join("\n")+"\n")
}
function reason(msg:string){
  if(msg.startsWith("expected ;"))return "do block without an explicit separator"
  if(msg.startsWith("expected )"))return "do block with an unbound action"
  if(msg.startsWith("expected ="))return "typed local binding"
  if(msg.startsWith("expected in"))return "local binding in a do block"
  if(msg.startsWith("no simple signature"))return "mutual definition"
  if(msg.startsWith("cannot inline Do"))return msg.replace("cannot inline Do","unsupported Do call")
  if(msg==="no width at Nat")return "character width needs Unicode data"
  if(msg==="{ expression")return "implicit universe argument"
  if(msg==="Binder.pin"||msg==="Defs.events")return "record field "+msg
  return msg
}
export function inventory(all:Primitive[],ok:Map<string,string>,miss:Map<string,string>){
  const sample=[["equation","line","pass","first obstruction remaining","population"]]
  for(const [k,pass] of draw){
    const [pkg,m,f]=k.split(".")
    const text=source(pkg==="julia"?m:pkg+"."+m)
    const line=text.split("\n").findIndex(l=>l.trimStart().startsWith(f+" ")&&l.includes(" ="))+1
    if(!line)throw Error("cannot locate "+k)
    const population=pkg!=="julia"?"library":text.split("\n")[line-1].startsWith(f+" =")?"Julia constant":"Julia function"
    sample.push([k,""+line,ok.has(k)?pass==="initial"?pass:"later":"no",ok.has(k)?"-":reason(miss.get(k)!),population])
  }
  table("lot.tsv",sample)
  const coverage=[["name","kind","source","line","pass","jobs","contract","hint or first obstruction","first pattern","calls in contracts",
    "perform entry","definition class","returns Next.calls"]]
  for(const r of all){
    const line=source(r.mod).split("\n").findIndex(l=>l.startsWith(r.lhs+" ="))+1
    if(!line)throw Error("cannot locate "+r.lhs)
    const yes=ok.has(r.name),typed=ok.has("on_"+r.name)
    const arms=workers.filter(w=>(w.origin??w.row.name)===r.name)
    const jobs=arms.map(w=>w.row.name)
    const calls=[...new Set(arms.map(w=>w.row.mod+"."+w.row.fn))]
    if(yes!==Boolean(jobs.length))throw Error("missing worker or contract for "+r.name)
    const hint=typed?"width":
      ok.get(r.name)?.includes("hidden(")?"hidden, cell":
      ok.get(r.name)?.includes("globals_module_name(")?"module_name parameter types":""
    const numeric=r.mod==="Bits"||r.mod==="Floats"
    const contract=jobs.length>1?"selector and perform":numeric?"selector":"perform"
    const handler=arms.find(w=>w.result.startsWith("Got<"))?.row
    const entry=handler?handler.mod+"."+handler.fn:"-"
    // Count only a direct return of the continuation for another call.
    const forwards=handler?.mod==="Calls"&&handler.rhs.startsWith("give (calls ")
    coverage.push([r.name,r.kind,r.mod+"."+r.fn,""+line,yes?hint?"hint":"script":"no",
      yes?jobs.join(", "):"-",yes?contract:"-",yes?hint||"-":reason(miss.get(r.name)!),r.lhs,calls.join(", ")||"-",
      entry,r.classification,handler?(forwards?"yes":"no"):"-"])
  }
  const distinct=new Set(workers.map(w=>w.row.name))
  if(distinct.size!==workers.length||new Set(all.map(r=>r.name)).size!==all.length)
    throw Error("duplicate job or table name")
  table("coverage.tsv",coverage)
  const handlers=coverage.slice(1).filter(r=>r[10]!=="-")
  console.log(handlers.length,"names with perform,",handlers.filter(r=>r[4]==="script").length,"without hints")
  for(const [name,rows,column] of [["lot",sample,2],["names including selectors",coverage,4]] as const){
    const counts:Record<string,number>={}
    for(const r of rows.slice(1))counts[r[column]]=(counts[r[column]]??0)+1
    console.log(name,counts)
  }
}
