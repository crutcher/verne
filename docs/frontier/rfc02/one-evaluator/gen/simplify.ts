// Remove administrative lambdas. Substitute a nontrivial operand only if
// it has a single use at the same lambda depth. Recheck every equation.
import {Node} from "./quote"
function uses(x:Node,d=0):number{
  if(x.label=="#"+d)return d?2:1
  let n=0
  for(const y of x.kids){
    n+=uses(y,d+Number(x.label=="lam"))
    if(n>1)break
  }
  return n
}
function replace(x:Node,v?:Node,d=0):Node{
  if(x.label[0]=="#"){
    const i=Number(x.label.slice(1))
    if(i==d){
      if(!v)throw Error("Bound variable in eta")
      if(!d||v.label[0]!="#")return v
      return {...v,label:"#"+(d+Number(v.label.slice(1)))}
    }
    return i<d?x:{...x,label:"#"+(i-1)}
  }
  return {...x,kids:x.kids.map(y=>replace(y,v,d+Number(x.label=="lam")))}
}
export function simplify(n:Node):Node{
  const x={...n,kids:n.kids.map(simplify)}
  const [f,a]=x.kids
  if(x.label=="lam"&&f.label=="app"&&f.kids[1].label=="#0"&&!uses(f.kids[0]))
    return replace(f.kids[0])
  if(x.label=="app"&&f.label=="lam"&&(a.label[0]=="#"||uses(f.kids[0])<=1))
    return replace(f.kids[0],a)
  return x
}
