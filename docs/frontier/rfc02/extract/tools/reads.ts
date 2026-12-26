// Open small read-only Do programs at the continuation. Nothing here
// can absorb a write. The resulting contract always compares both
// result and state.
import {rows,eq,signature,term,type Term} from "./source"
import {borrow,emit,extensions,lower,matrix,model,own,ty,use,val,type Env,type Value} from "./lower"

// Each program and its module
const programs=new Map([["typeof_row","TypeRows"],["current_scope","Fields"],["scope_index","Fields"],
  ...["thread_row","started","generating","finalizing"].map(n=>[n,"Tasks"] as [string,string])])
const stops=new Set(["throw","undefined_reference","undefined_behavior","can't_happen","not_yet"])
type Next=(v:Value)=>Value
// What follows a program that branches goes into every branch that returns. A branch that ends the program needs its result type.
const pending:Next[]=[]
function branches(on:Value,cases:{ps:Term[],body:Term}[],env:Env,k:Next,want:string):Value{
  const n=term(String(pending.push(k)-1))
  return val(matrix([val(borrow(on),on.type,true)],cases.map(c=>({ps:c.ps,body:term("$open",n,c.body),env:new Map(env)})),want,env.size),want)
}
function open(t:Term,env:Env,k:Next,want:string):Value{
  const [a,b,c]=t.args
  if(stops.has(t.op))return lower(t,env,want)
  if(t.op==="elim")return branches(lower(a,env),t.args.slice(1).map(x=>({ps:[x.args[0]],body:x.args[1]})),env,k,want)
  if(t.op==="loaded")return branches(lower(a,env),rows("Fields",t.op).map(r=>({ps:eq(r.lhs).args,body:eq(r.rhs)})),env,k,want)
  if(t.op==="give")return k(lower(a,env))
  if(t.op==="definitions")return k(val("&heap.defs","Defs",true))
  if(t.op==="cell"){
    const p=borrow(lower(a,env)),i=borrow(lower(b,env))
    return k(val("cell("+p+", "+i+", heap)","Option<Cell>"))
  }
  if(t.op==="bind"){
    return open(b,env,y=>{
      const next=new Map(env)
      next.set(a.op,y)
      return open(c,next,k,want)
    },want)
  }
  const mod=programs.get(t.op)
  if(mod){
    const r=rows(mod,t.op)[0],next=new Map(env)
    eq(r.lhs).args.forEach((p,i)=>next.set(p.op,lower(t.args[i],env)))
    return open(eq(r.rhs),next,k,want)
  }
  throw Error("cannot inline Do "+t.op)
}
export function installReads(){
  extensions.push((t,env,want)=>{
    const p=t.args.map(x=>()=>borrow(lower(x,env)))
    if(t.op==="hidden"||t.op==="same_ref"){
      return val(t.op+"("+p[0]()+", "+p[1]()+")",t.op==="same_ref"?"bool":"Nat")
    }
    if(t.op==="$open")return open(t.args[1],env,pending[Number(t.args[0].op)],want!)
    if(t.op==="place_of"&&t.args[1].op==="field_names"&&t.args[1].args[1].op==="K.Task"&&t.args[2].op==="0"){
      return val("task_field("+borrow(lower(t.args[1].args[0],env))+", "+p[0]()+")","Option<Nat>")
    }
    if(!env.has("$heap"))return
    if(t.op==="value")return open(t.args[0],env,r=>val("Got::Got(Next::gives("+own(r)+"))","Got<Next>"),"Got<Next>")
    if(t.op==="bind"){
      return open(t.args[1],env,y=>{
        const next=new Map(env)
        next.set(t.args[0].op,y)
        return lower(t.args[2],next,want)
      },want!)
    }
  })
}
export function reader(fn:string) {
  const types=signature("Tasks",fn).map(ty)
  const ret=types.pop()!,env:Env=new Map()
  const args=types.map((t,i)=>{
    env.set("p"+i,val("p"+i,t,true))
    return {op:"p"+i,args:[]}
  })
  const body=open({op:fn,args},env,r=>val("Got::Got("+own(r)+")",ret),ret)
  const call=use("Tasks")+"."+fn+types.map((t,j)=>" "+model("p"+j,t)).join("")
  return emit("tasks_"+fn,types.map((t,j)=>"p"+j+": &"+t).join(", ")+", heap: &State",ret,
    "(me : _) → (result, heap.now) ≡ "+use("Verbs")+".perform me ("+call+") heap.now",body.code)
}
