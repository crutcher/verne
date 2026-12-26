// For timing only, remove the last wrappers in a group. Walk through
// Fast.unary or Fast.binary to recover the actual original term. At the
// bottom of each group check its exact code against the earlier build.
import {mkdirSync,readFileSync,writeFileSync,symlinkSync} from "node:fs"
import {Graph,natives} from "../../docs/frontier/rfc02/one-evaluator/graph"
const W=process.env.EVAL_WORK!
const [base,from,dest,limit,arity]=process.argv.slice(2)
const path=(n:string)=>readFileSync(W+"/"+n+".path","utf8").trim()
const d=W+"/variant-"+dest
const instructions="lit ident left right seq fork lam call split fix prim attempt access applied closed memo".split(" ")
const ops="addN subN mulN divN modN powN maxN minN xorN andN orN logN cmpN".split(" ")
for(const folder of ["work","labels"]) {
  mkdirSync(d+"/"+folder,{recursive:true})
  for(const term of ["step","see"]){
    const f="/"+folder+"/"+term
    const g=new Graph(),h=new Graph()
    const root=g.codeId(path(from)+f)
    const r=(i:number)=>g.code[i].split(" ").map(Number)
    const expect=(i:number,op:number)=>{
      const a=r(i)
      if(a[0]!==op)throw Error(g.code[i]+" expected "+op)
      return a
    }
    const seen=new Map<number,number>()
    function visit(i:number):number{
      if(seen.has(i))return seen.get(i)!
      const row=g.code[i].split(" ")
      const op=+row[0]
      if(op===6){
        let n=0, t=i
        while(r(t)[0]===6){n++;t=r(t)[1]}
        const [tag,k,slow]=r(t)
        // A suffix of a three-argument wrapper also starts with two
        // lambdas. Check the application spine before removing it.
        let arityMatch=!arity
        if(arity && tag===11 && n===Number(arity)){
          let probe=slow
          for(let j=0;j<n && r(probe)[0]===13;j++)probe=r(probe)[1]
          arityMatch=r(probe)[0]===14
        }
        if(tag===11 && k>=Number(limit) && arityMatch){
          t=slow
          if(r(t)[0]===13){
            for(let j=0;j<n;j++)t=expect(t,13)[1]
            return visit(expect(t,14)[1])
          }
          for(let j=0;j<n;j++){
            const [,fork,call]=expect(t,4)
            expect(call,7)
            t=expect(fork,5)[1]
          }
          const [,zero,body]=expect(t,4)
          if(g.code[zero]!=="0 0")throw Error("Expected link")
          return visit(body)
        }
      }
      for(const j of ([4,5,8,13].includes(op)?[1,2]:[6,9,14,15].includes(op)?[1]:op===11?[2]:[]))
        row[j]=String(visit(+row[j]))
      const id=h.intern("C",row.join(" ")).n
      seen.set(i,id)
      return id
    }
    const result=visit(root)
    const rows=h.code.map((line,i)=>{
      const [tag,...args]=line.split(" "),op=Number(tag)
      return "x"+i+" = "+[instructions[op],...args.map((x,j)=>op===0||op===12?x:op===10?ops[+x]:op===11&&!j?natives[+x]:"x"+x)].join(" ")+"\n"
    })
    if(base!=="-"&&result!==h.codeId(path(base)+f))throw Error("Does not recover "+base+f)
    writeFileSync(d+f,rows.join("")+"root = x"+result+"\n")
    console.log(folder,term,result)
  }
}
writeFileSync(W+"/"+dest+".path",d+"\n")
for(const suffix of ["","-counter"])symlinkSync(W+"/"+from+suffix,W+"/"+dest+suffix)
symlinkSync(path(from)+"/labels/names",d+"/labels/names")
