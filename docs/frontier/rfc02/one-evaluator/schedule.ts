// Arguments are the shared normal forms of step, see and one or more images.
import {Graph} from "./graph"
const [, , step, see, ...images]=process.argv
const g=new Graph()
const a=g.codeId(step)
const b=g.codeId(see)
const z=g.intern("V","0 0").n
const q=g.intern("V","1 "+z+" "+z).n
const quiet=g.intern("V","1 "+z+" "+q).n
const rows=[]
for(const image of images){
  const state=g.read(image)
  if(state.kind!="V")throw Error("Expected a state")
  for(const budget of (process.env.BUDGET??"500").split(",")){
    rows.push([budget,process.env.FUEL??"10000000",a,b,state.n,quiet,0].join(" "))
  }
}
process.stdout.write(g.input(rows))
