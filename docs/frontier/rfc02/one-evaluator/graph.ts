// Convert the shared normal form of a Code or V into the driver's tables.
// Read applications by arity, from right to left. No recursive descent.
import {readFileSync} from "node:fs"

const instructions = "lit ident left right seq fork lam call split fix prim attempt access applied closed memo".split(" ")
const operations = "addN subN mulN divN modN powN maxN minN xorN andN orN logN cmpN".split(" ")
export const natives = ["atIndex","atKey","firstInOp","textEq","fullPrefix","ownName","noRemovals","typeEq","valEq","appendOp","containsOp","alikeOp","membersOp","otherMethod","shortlist","lengthOp","givenOp","usedOp","exportedOp","sideOp","putOp","freeOp","unionOp","giveOp"]
const values = ["num","pair","clos"]
type Id = {kind:string,n:number,decimal?:string}
export class Graph {
  code:string[]=[]
  data:string[]=[]
  pool=new Map<string,Id>()
  intern(kind:string,row:string) {
    const key=kind+row
    if(!this.pool.has(key))this.pool.set(key,{kind,n:(kind=="C"?this.code:this.data).push(row)-1})
    return this.pool.get(key)!
  }
  read(path:string){
    const refs=new Map<string,Id>()
    let last:Id|undefined
    for(const line of readFileSync(path,"utf8").split("\n")) {
      const cut=line.indexOf(" = ")
      if(cut<0)continue
      const lhs=line.slice(0,cut)
      const seq=line.slice(cut+3).replace(/[()]/g," ").trim().split(/\s+/)
      const stack:Id[]=[]
      const pop=(k:string)=>{
        const id=stack.pop()
        if(id?.kind!=k)throw Error("Expected "+k+" in "+lhs)
        return id.decimal ?? id.n
      }
      while(seq.length){
        const token=seq.pop()!
        if(refs.has(token)){stack.push(refs.get(token)!);continue}
        const s=token.split(".").at(-1)!
        const k=natives.indexOf(s), c=instructions.indexOf(s), v=values.indexOf(s), op=operations.indexOf(s)
        if(c>=0||v>=0) {
          const args=(c>=0?["n","","","","CC","CC","C","","CC","C","o","kC","n","CC","C","C"][c]:["n","VV","CV"][v])
          const row=[c>=0?c:v,...[...args].map(pop)].join(" ")
          stack.push(this.intern(c>=0?"C":"V",row))
        }else if(k>=0)stack.push({kind:"k",n:k})
        else if(op>=0)stack.push({kind:"o",n:op})
        else if(/^\d+$/.test(s))stack.push({kind:"n",n:0,decimal:s})
        else throw Error("Unexpected token "+token+" in "+lhs)
      }
      if(stack.length!=1)throw Error("Not one node "+lhs)
      last=stack[0]
      refs.set(lhs,last)
    }
    if(!last)throw Error("No shared normal form in "+path)
    return last
  }
  codeId(path:string){
    const root=this.read(path)
    if(root.kind!=="C")throw Error("Expected code")
    return root.n
  }
  input(requests:string[]){
    return [this.code.length,...this.code,this.data.length,...this.data,requests.length,...requests].join("\n")+"\n"
  }
}
if (import.meta.main) {
  const graph=new Graph()
  const root=graph.codeId(process.argv[2])
  const zero=graph.intern("V","0 0").n
  const fuel=process.argv[3]??"100000000"
  const count=Number(process.argv[4]??"1")
  process.stdout.write(graph.input(Array(count).fill(fuel+" "+root+" "+zero)))
}
