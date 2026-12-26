// Keep the printed core, object terms, checking logs and normal forms out
// of the checkout. The only line on standard output is the project path.
import {readFileSync, writeFileSync} from "node:fs"
const root=import.meta.dir
const jobs=process.env.JOBS??"2"
const checker=process.env.ANTT??"antt"
function run(cwd:string,args:string[],file?:string) {
  const child=Bun.spawnSync(args,{cwd,maxBuffer:64*1024*1024})
  const out=child.stdout.toString(),err=child.stderr.toString()
  if(file)writeFileSync(cwd+"/work/"+file+".log",err)
  if(!child.success){
    console.error((out+"\n"+err).slice(0,2400))
    throw Error(args.join(" ")+" failed in "+cwd)
  }
  return out.trimEnd()
}
const p=run(root,["bun","gen/stage.ts"])
console.error("Project",p)
console.error(run(p,["bun",root+"/gen/bodies.ts"]))
run(p,["bun",root+"/gen/gen.ts"])
const limits=["-j",jobs,"--process-memory","4GiB"]
const fresh=process.argv.includes("--no-cache")?["--no-cache"]:[]
const result=run(p,[checker,"check",...limits,...fresh,"src"],"check")
writeFileSync(p+"/work/check.out",result)
const log=readFileSync(p+"/work/check.log","utf8").trimEnd()
console.error(log.split("\n").at(-1))
for(const [module,tag] of [["Finish","step"],["Finish","see"],["Writing","code"]]){
  const shared=run(p,[checker,"nf",...limits,"--shared","--whole","src/"+module+".antt",tag],tag)
  writeFileSync(p+"/work/"+tag,shared+"\n")
}
console.log(p)
