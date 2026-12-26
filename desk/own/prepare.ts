// Catch up with completed exports. Each worker owns its print directory.
import {existsSync,readFileSync,readdirSync,renameSync,writeFileSync,mkdirSync,rmdirSync} from "node:fs"
const W=process.env.EVAL_WORK!, dir=import.meta.dir
const ids=readdirSync(W+"/logs").filter(x=>x.endsWith(".export")&&readFileSync(W+"/logs/"+x,"utf8").startsWith("OK ")).map(x=>x.split(".")[0])
const missing=ids.filter(i=>!existsSync(W+"/answers/"+i+".json"))
const extra=process.argv.includes("--reverse")
if(extra)missing.reverse()
const busy=W+"/reference-lock/"
mkdirSync(busy,{recursive:true})
const byName=JSON.parse(readFileSync(W+"/names.json","utf8"))
const previous = new Set(readFileSync(W+"/right","utf8").trim().split(/\s+/))
function compare(ids:string[]) {
  const r=Bun.spawnSync(["bun",dir+"/reference.ts",...ids],{stdout:"inherit",stderr:"pipe",env:{...process.env,EXTRA_PRINT:extra?"1":"0"}})
  if(!r.success){
    if(ids.length>1) for(const id of ids) compare([id])
    else console.error(ids[0],byName[ids[0]],r.stderr.toString().match(/error:.*/)?.[0])
  }
}
if(!process.argv.includes("--states"))
  while(missing.length){
    const group:string[]=[]
    while(group.length<8 && missing.length){
      const id=missing.shift()!
      try{mkdirSync(busy+id)}catch(e:any){if(e.code==="EEXIST")continue;throw e}
      if(existsSync(W+"/answers/"+id+".json"))rmdirSync(busy+id)
      else group.push(id)
    }
    if(group.length)try { compare(group) } finally { for(const id of group)rmdirSync(busy+id) }
  }
else {
  mkdirSync(W+"/shared",{recursive:true})
  const project=readFileSync(W+"/port.path","utf8").trim()
  for(const id of ids){
    const answer=W+"/answers/"+id+".json", file=W+"/shared/"+id
    if(!existsSync(answer)||existsSync(file))continue
    if(!previous.has(id)&&JSON.parse(readFileSync(answer,"utf8")).verdict!=="right")continue
    const r=Bun.spawnSync(["bun","docs/frontier/rfc02/one-evaluator/image.ts",id,"--project",project,"--images",W+"/project/src"],
      {timeout:120000,maxBuffer:128*1024*1024})
    if(!r.success)console.error(id,r.stderr.toString().slice(-300))
    else {
      writeFileSync(file+".tmp",r.stdout)
      renameSync(file+".tmp",file)
      console.log(id,r.stdout.length)
    }
  }
}
