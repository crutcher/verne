// Retarget the eliminator to the very same meaning with delayed results.
// Thus a nullary case can be a large program without running on every call.
import {T,fn,data,head,generic,list,nat} from "./core"
import {fields,fold,deferred,stored} from "./alphabet"
import {Node,node,apply,lams} from "./quote"

export const delay=(r:T):T=>["delayT",r]
export const hold=(x:Node)=>node("hold",delay(x.t),[x])
export const force=(x:Node)=>node("force",x.t[1],[x])

// Under new binders old free variables move out by that many places.
function shift(x:Node,n:number,depth=0):Node {
  if(!n)return x
  if(x.label.startsWith("#")){
    const i=+x.label.slice(1)
    return i<depth ? x : node("#"+(i+n),x.t)
  }
  return {...x,kids:x.kids.map(c=>shift(c,n,depth+Number(x.label=="lam")))}
}

function branch(x:Node,before:T[],after:T[],strict:boolean):Node {
  const n=before.length
  if(!n)return hold(x)
  const delayed=after.map(t=>head(t)=="delayT")
  function change(x:Node,depth:number):Node {
    if(x.label.startsWith("#")){
      const i=n-1+depth-Number(x.label.slice(1))
      if(delayed[i])return force(node(x.label,after[i]))
      return x
    }
    return {...x,kids:x.kids.map(c=>change(c,depth+Number(x.label=="lam")))}
  }
  let y=x
  for(let i=0;i<n;i++){
    if(y.label!="lam"){
      y=shift(y,n-i)
      for(let j=i;j<n;j++)y=apply(y,node("#"+(n-j-1),before[j]))
      break
    }
    y=y.kids[0]
  }
  const b=delayed.some(Boolean)?change(y,0):y
  return lams(after,strict?b:hold(b))
}

export function selected(d:string,a:T,r:T,arms:Node[],scr?:Node) {
  const cs=data.get(d)!
  const demand=d==list||d==nat
  const delayed=arms.map((x,i)=>{
    const c=cs[i],ts=fields(c,a,delay(r)).ts
    const arm=branch(x,fields(c,a,r).ts,ts,demand)
    return deferred(c.key)?branch(arm,ts,stored(c.key,ts),true):arm
  })
  const source=generic.has(d)?[d,a]:d
  const t=fn([...delayed.map(x=>x.t),source],demand?r:delay(r))
  const label=demand?(d==list?"D.foldList":"D.foldNat"):fold(d)
  const f=delayed.reduce(apply,node(label,t))
  if(demand)return scr?apply(f,scr):f
  if(scr)return force(apply(f,scr))
  return lams([source],force(apply(shift(f,1),node("#0",source))))
}

// The specificity test has a three-way conditional. Only the chosen
// computation is needed, and an unsure comparison can skip both.
export function decide(v:T,why:T,check:Node,yes:Node,no:Node){
  const a=delay(v),r=fn([a,a],v)
  const branches=[
    lams([a,a],force(node("#1",a))),
    lams([a,a],force(node("#0",a))),
    lams([why,a,a],apply(node("X.makeRows_unsure",fn([why],v)),node("#2",why)))
  ]
  const op=node("X.foldRows_Verdict",fn([...branches.map(b=>b.t),v],r))
  return [...branches,check,hold(yes),hold(no)].reduce(apply,op)
}
