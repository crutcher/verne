// Read the generated representation of Meaning.Sight. The host is outside
// the theorem. It proposes a finite log, replays it from the original state,
// and reads the transcript of that replay. Previous attempts print nothing.
import {Graph} from "./graph"

type V = bigint | [V,V]
function tree(s:string):V {
  const stack:V[]=[]
  for(const t of s.match(/\d+|[()]/g)??[]){
    if(t=="(") continue
    if(t==")"){
      if (stack.length<2)throw Error("Short observation")
      const b=stack.pop()!
      stack.push([stack.pop()!,b])
    }else stack.push(BigInt(t))
  }
  if(stack.length!=1)throw Error("Bad observation")
  return stack[0]
}
const nat=(x:V)=>{if(typeof x!="bigint")throw Error("Expected a natural");return x}
function field(x:V,n=0):V {
  while(n--){if(!Array.isArray(x))throw Error("Missing field"); x=x[1]}
  if(!Array.isArray(x))throw Error("Expected a pair")
  return x[0]
}
function payload(x:V) {
  if(!Array.isArray(x))throw Error("Expected a tagged value")
  return x[1]
}
const tag=(x:V)=>Number(nat(field(x)))
function bytes(x:V){
  const ns:number[]=[]
  while(tag(x)==1){
    const n=nat(field(payload(x)))
    if(n>255n)throw Error("Bad byte")
    ns.push(Number(n))
    x=payload(payload(x))
  }
  if(tag(x)!=0)throw Error("Bad list")
  return Buffer.from(ns)
}
export function end(v:V){
  if(tag(v)!=0)return "waits"
  const x=field(payload(v))
  if(tag(x)==0)return "came_back"
  const y=field(payload(x))
  switch(tag(x)){
    case 1:return "fell "+bytes(y).toString()
    case 2:return "left "+nat(y).toString()
    case 3:return "stopped "+["unsupported","gave_up","undefined","impossible"][tag(y)]+" "+JSON.stringify(bytes(field(payload(y))).toString())
    default:throw Error("Unknown ending")
  }
}
function request(v:V){
  if(tag(v)!=1)throw Error("Move after end")
  const threads=field(payload(v))
  if(tag(threads)==0)return
  const first=field(payload(threads))
  if(tag(first)==1)return payload(first)
}
const idle="(1 ((1 ((0 0) (0 0))) 0))"

export class Player {
  g=new Graph()
  num=(x:bigint|number)=>this.g.intern("V","0 "+x).n
  pair=(x:number,y:number)=>this.g.intern("V","1 "+x+" "+y).n
  z=this.num(0)
  pack=(tag:number,...args:number[])=>this.pair(this.num(tag),args.reduceRight((v,a)=>this.pair(a,v),this.z))
  entry=(input:number)=>this.pair(this.z,input)
  quiet=this.entry(this.pack(0))
  step:number
  see:number
  constructor(readonly driver:string,step:string,see:string) {
    this.step=this.g.codeId(step)
    this.see=this.g.codeId(see)
  }
  // Match the sample's quiet thread-zero host. Write a byte only from a
  // request for which an answer was actually consumed in this replay.
  reply(q:V,k:number,out:Buffer[],err:Buffer[]) {
    const number=(n:bigint|number)=>this.pack(0,this.num(n))
    const args=payload(q)
    switch(tag(q)){
      case 0:{
        const b=bytes(field(args,1))
        ;(nat(field(args))<=1n?out:err).push(b)
        return number(b.length)
      }
      case 1:return this.pack(1,this.pair(this.z,this.z))
      case 2:return number(1000000000n*BigInt(k+1))
      case 3:{
        const n=nat(field(args))
        if(n>1000000n)throw Error("Host entropy limit")
        let l=this.pair(this.z,this.z)
        for(let i=0;i<Number(n);i++)l=this.pair(this.num(1),this.pair(this.num(7),l))
        return this.pack(1,l)
      }
      case 4:return number(0)
      case 5:return number(bytes(field(args)).equals(Buffer.from("time"))?4745336555193761792n:0n)
      default:throw Error("Unknown host request")
    }
  }
  play(image:string,budget:number,fuel=500000000,hints:string="",limitSeconds=Infinity) {
    const deadline=performance.now()+1000*limitSeconds
    const state=this.g.read(image)
    if(state.kind!="V")throw Error("Expected a state")
    const log:number[]=[], answered:number[]=[]
    // Optional proposed replies. The transcript check below must confirm
    // the position and exact answer of every one before returning.
    for(const [,pos,tag,value] of hints.matchAll(/\((\d+), ([01]), (\d+)\)/g)){
      const i=Number(pos),n=BigInt(value)
      if(!Number.isSafeInteger(i)||i<log.length||i>=budget||n>=2n**64n)throw Error("Bad log position or value")
      let d:number
      if(tag=="0")d=this.pack(0,this.num(n))
      else{
        if(n>1000000n)throw Error("Too many bytes")
        let l=this.pair(this.z,this.z)
        for(let j=0;j<Number(n);j++)l=this.pair(this.num(1),this.pair(this.num(7),l))
        d=this.pack(1,l)
      }
      while(log.length<i)log.push(this.quiet)
      log.push(this.entry(this.pack(1,d)))
      answered.push(i)
    }
    let total=0
    for(;;){
      const input=this.g.input([[budget,fuel,this.step,this.see,state.n,this.quiet,log.length,...log].join(" ")])
      const t=performance.now()
      const timeout=Math.min(Number(process.env.TIMEOUT_MS??600000),Math.ceil(deadline-t))
      if(timeout<=0)throw Error("Run failed after reaching the playback limit")
      const p=Bun.spawnSync([this.driver],{stdin:Buffer.from(input),maxBuffer:128*1024*1024,timeout,killSignal:"SIGKILL"})
      const seconds=(performance.now()-t)/1000
      total+=seconds
      if(!p.success)throw Error("Run failed after "+seconds.toFixed(3)+"s: "+(p.signalCode??p.exitCode)+" "+p.stderr.toString().slice(0,160))
      const [line,...trace]=p.stdout.toString().trimEnd().split("\n")
      const m=line.match(/^(\d+) (over|budget|uncovered|no-view)(?: (.+))?$/)
      if(!m||Number(m[1])!=trace.length)throw Error("Bad transcript length")
      let k=0
      const known=answered.length
      const out:Buffer[]=[],err:Buffer[]=[]
      for(const [i,s] of trace.entries()){
        if(s==idle)continue
        const q=request(tree(s))
        if(!q)continue
        const id=this.entry(this.pack(1,this.reply(q,k,out,err)))
        if(i>=log.length){
          while(log.length<i)log.push(this.quiet)
          log.push(id)
          answered.push(i)
          break
        }
        if(log[i]!=id||answered[k]!=i)throw Error("Log changed during replay")
        k++
      }
      if(k!=known && (k>known || answered[k]<trace.length))throw Error("A previous request was lost")
      if(known<answered.length) {
        if(log.length>trace.length)throw Error("Incomplete replay")
        continue
      }
      return {moves:trace.length,reason:m[2]=="no-view"?m[3]:m[2],end:m[2]=="no-view"?"no view":end(tree(m[3])),
        out:Buffer.concat(out).toString("hex"),err:Buffer.concat(err).toString("hex"),
        requests:k,seconds,total}
    }
  }
}
if(import.meta.main) {
  const [, ,driver,step,see,image,budget,fuel]=process.argv
  console.log(JSON.stringify(new Player(driver,step,see).play(image,Number(budget),fuel?Number(fuel):undefined)))
}
