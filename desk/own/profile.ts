// Assign instruction occurrences to the innermost quoted definition in
// the source tree. A closure therefore retains the owner of its body.
// Charge return transitions to the instruction that produced the value.
import {readFileSync, writeFileSync} from "node:fs"
import {Graph} from "../../docs/frontier/rfc02/one-evaluator/graph"
import {Player} from "../../docs/frontier/rfc02/one-evaluator/play"
import {budget as cap,cases as ten,fuel} from "./time"
const work=process.env.EVAL_WORK!
const name=process.argv[2]
const budget=Number(process.argv[3]??cap),cases=process.argv[4]?.split(",")??ten
const dest=process.argv[4]?name+"-"+budget:name
const dir=readFileSync(work+"/"+name+".path","utf8").trim()
const labels=dir+"/labels"
const names=readFileSync(labels+"/names","utf8").trimEnd().split("\n")
const code=new Graph(), clean=new Graph(), counted=new Graph()
const rows= (x:number) => code.code[x].split(" ").map(Number)
const saved=new Map<string,[number,number]>()
function visit(i:number,who:number):[number,number] {
  const key=i+" "+who
  if(saved.has(key))return saved.get(key)!
  const [op,a,b]=rows(i)
  if(op===4){
    const [s,f,r]=rows(a)
    if(s===4 && code.code[r]==="3"){
      const [t,l,d]=rows(f)
      if(t===5 && code.code[d]==="1" && rows(l)[0]===0){
        const id=rows(l)[1]-11000000000
        if(id>0&&id<names.length)return visit(b,id)
      }
    }
  }
  const refs=({4:[1,2],5:[1,2],6:[1],8:[1,2],9:[1],11:[2],13:[1,2],14:[1],15:[1]} as Record<number,number[]>)[op]??[]
  const words=code.code[i].split(" ")
  const stamp=words.slice()
  for(const j of refs){
    const [plain,marked]=visit(+words[j],who)
    words[j]=String(plain)
    stamp[j]=String(marked)
  }
  const plain=clean.intern("C",words.join(" ")).n
  const body=counted.intern("C",stamp.join(" ")).n
  const result:[number,number]=[plain,counted.intern("C","99 "+who+" "+body).n]
  saved.set(key,result)
  return result
}
const [step,see]=["step","see"].map(tag=>{
  const [stripped,root]=visit(code.codeId(labels+"/"+tag),0)
  if(stripped!==clean.codeId(dir+"/work/"+tag))throw Error(tag+" changed under erasure")
  return root
})
const ordinary=new Player(work+"/"+name,dir+"/work/step",dir+"/work/see")
const counts=names.map(()=>[] as number[])
for(const id of cases){
  const start=ordinary.g.data.length
  const state=ordinary.g.read(work+"/shared/"+id)
  if(state.kind!=="V"||ordinary.g.data.some(v=>v.startsWith("2 ")))throw Error("Unexpected closure")
  counted.data=ordinary.g.data
  const cmd=(s:number,v:number)=>[[budget,fuel,s,v,state.n,ordinary.quiet,0].join(" ")]
  const sample=Bun.spawnSync([work+"/"+name+"-counter"],{stdin:Buffer.from(counted.input(cmd(step,see))),timeout:180000})
  const check=Bun.spawnSync([ordinary.driver],{stdin:Buffer.from(ordinary.g.input(cmd(ordinary.step,ordinary.see))),timeout:180000})
  if(!check.success||!sample.success||!check.stdout.equals(sample.stdout))throw Error(id+" transcript mismatch")
  const ns=names.map(()=>0)
  let hits=0,savedTicks=0
  for(const line of sample.stderr.toString().trimEnd().split("\n")){
    if(line.startsWith("hit ")){hits++;savedTicks+=Number(line.slice(4));continue}
    const [owner,n]=line.split(" ").map(Number)
    ns[owner]+=n
  }
  ns.forEach((n,i)=>counts[i].push(n))
  for(const row of ordinary.g.data.splice(start))ordinary.g.pool.delete("V"+row)
  console.log(id,ns.reduce((a,b)=>a+b),hits,savedTicks,check.stdout.toString().split("\n")[0].slice(0,45))
}
const rowsOut=counts.map((xs,i)=>[names[i],xs.reduce((a,b)=>a+b),...xs]).sort((a,b)=>Number(b[1])-Number(a[1]))
writeFileSync(work+"/"+dest+".ticks",[["owner","ticks",...cases],...rowsOut].map(r=>r.join("\t")+"\n").join(""))
