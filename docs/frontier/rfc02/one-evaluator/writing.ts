// Compare the normal form for the five-sort example with a real execution.
import {Graph} from "./graph"
const [, ,driver,form]=process.argv
const g=new Graph()
const root=g.codeId(form)
const zero=g.intern("V","0 0").n
const input=g.input(["100000000 "+root+" "+zero])
const r=Bun.spawnSync([driver],{stdin:Buffer.from(input),stderr:"inherit"})
const ns=[3,1,84,2,0,9,24,1,0,5,25,17,4,0,24,8,15,2,22,2,6,7,8]
const text=ns.reduceRight((t,n)=>"(1 ("+n+" "+t+"))","(0 0)")
if(!r.success||r.stdout.toString().trim()!=text)throw Error("Wrong written_ty answer")
console.log("written_ty",ns.join(" "),g.code.length+" shared instructions")
