// Specialise the table name and the input constructor pattern. The
// arguments to the worker are exactly the leaves of that pattern.
// The contract applies the original table, including the name and
// the reconstructed list, to arbitrary unused context and state.
import {eq,rows,source,term,type Primitive,type Term} from "./source"
import {emit,extensions,lower,model,own,param,ty,use,val,type Env,type Value} from "./lower"

export function data(mod:string,name:string) {
  const body=source(mod).split("pub data "+name+" : Type 0 where\n")[1].split(/\n(?! )/)[0]
  const variants:string[]=[],models:string[]=[]
  for(const line of body.trim().split("\n")) {
    const [n,sig]=line.trim().split(" : ")
    const ts=sig.split(" → ").slice(0,-1).map(t=>ty(eq(t)))
    variants.push("    "+n+(ts.length?"("+ts.join(", ")+")":"")+",")
    models.push("    ghost "+n+" = { "+use(mod)+"."+n+" };")
  }
  return `#[derive(Drop)]
pub enum ${name} {
${variants.join("\n")}
}

impl Model for ${name} {
    ghost Value = { ${use(mod)}.${name} };
${models.join("\n")}
}`
}

const ctor:Record<string,[string,string,...string[]]>={
  named:["Ty","Named","u64","Vec<Cell>"],
  ref:["Val","Ref","Ty","Ref"], typ:["Val","Typ","Ty"], sym:["Val","Sym","Vec<u8>"],
  bits:["Val","Bits","Ty","Nat"], def:["Val","Def","Ty","u64"],
  ptr:["Val","Ptr","Ty","Place","u64"], inside:["Place","Inside","Ref"],
  letters:["Place","Letters","Vec<u8>"], entry:["Place","Entry","Foreign"],
  gives:["Next","gives","Val"], chooses:["Next","chooses","Ref"],
  calls:["Next","calls","Val","Vec<Val>","Nat"], says:["Asked","says","Val"],
  wonders:["Asked","wonders","Pending"], number:["Datum","Number","u64"],
  timing:["Pending","Timing","Ty"], sampling:["Pending","Sampling","Ty"],
  querying:["Pending","Querying","Vec<u8>","Vec<Datum>","Receipt"],
  time_of_day:["Pending","TimeOfDay","Ty","Place","u64"], total_bytes:["Pending","TotalBytes","Place","u64"],
  no_result:["Receipt","NoResult"], count_as:["Receipt","CountAs","Ty"],
}
function literal(t:Term) {
  if(!/^"(?:[^"\\]|\\.)*"$/.test(t.op))throw Error("dynamic string")
  return "b"+t.op+".to_vec()"
}
export function install(){
  extensions.push((x,env,want)=>{
    const {args}=x,[a,b]=args,op=ctor[x.op.replace(/^S\./,"")]?x.op.replace(/^S\./,""):x.op
    const child=(i:number,t?:string)=>lower(args[i],env,t)
    const arg=(i:number,t?:string)=>own(child(i,t))
    if(op==="ask")return val("Got::Got(Asked::wonders("+arg(0,"Pending")+"))","Got<Asked>")
    if(op==="number"&&child(0).type!=="u64")throw Error("unbounded request payload")
    if(op==="give"||op==="throw"){
      const r=child(0)
      return val("Got::"+(op==="give"?"Got":"Threw")+"("+own(r)+")",want??"Got<"+r.type+">")
    }
    if(op==="not_yet"||op==="undefined_behavior")return val("stop_"+op+"("+a.op+")",want!)
    if(op==="can't_happen"){
      const kind="Impossible"
      return val("Got::Stopped(Stop::"+kind+"("+literal(a)+"))",want!)
    }
    if(op==="bytes")return val(literal(a),"Vec<u8>")
    if(op.startsWith("N."))return val("Foreign::"+op.slice(2),"Foreign")
    if(op==="more"||op==="gap"){
      const head=op==="gap"?"None":"Some("+arg(0)+")"
      return val("cons("+head+", "+arg(args.length-1)+")","Vec<Cell>")
    }
    if(op==="empty")return val("Vec::new()","Vec<Cell>")
    if(op==="struct")return val("Val::Struct("+arg(0)+", "+arg(1)+")","Val")
    if(op==="binding"||op==="global_ref"){
      const next=new Map(env)
      next.set("m",child(0));next.set("x",child(1))
      return lower(eq(rows("Bindings",op)[0].rhs),next)
    }
    if(op==="or_else"){
      const el=child(0)
      if(el.type!=="Option<Ref>")throw Error("or_else "+el.type)
      return val("match "+el.code+" { Some(x) => copy_ref(x), None => "+arg(1)+" }","Ref")
    }
    if(ctor[op]){
      const [t,n,...fields]=ctor[op]
      if(fields.length!==args.length)throw Error("arity "+op)
      const s=args.map((_,i)=>arg(i,fields[i]))
      return val(t+"::"+n+(s.length?"("+s.join(", ")+")":""),t)
    }
  })
}

export type Input={type:string,byValue:boolean}
export type Worker={row:Primitive,origin?:string,inputs:Input[],result:string,goal:string,reads?:boolean}
export const workers:Worker[]=[]
const here:Record<string,string>={"h.me":"Ref","h.world":"Nat","h.thread":"Nat","h.chosen":"Option<Ref>"}
export function effect(r:Primitive) {
  // Intrinsic argument specialisation uses only the first pattern.
  // Its equation must reduce with no assumptions about the later ones.
  if(r.count!==1&&r.mod!=="Intrinsics")throw Error("overlapping clauses in "+r.fn)
  const rhs=eq(r.rhs)
  const env:Env=new Map(),params:string[]=[],inputs:Input[]=[]
  const input=(n:string,t:string)=>{
    const p="p"+params.length, byValue=t.startsWith("Vec<")&&t!=="Vec<Cell>"
    params.push(p+": "+(byValue?t:param(t)))
    inputs.push({type:t,byValue})
    env.set(n,val(p,t,!byValue&&param(t).startsWith("&")))
    if(t==="Vec<Cell>")return "("+use("Types")+".pack_cells "+p+".now)"
    return byValue?p:model(p,t)
  }
  function pattern(p:Term,t:string):string {
    if(p.op==="[]")return "[]"
    if(p.op==="∷")return "("+pattern(p.args[0],"Val")+" ∷ "+pattern(p.args[1],"Vec<Val>")+")"
    if(!p.args.length)return input(p.op,t)
    if(!ctor[p.op])throw Error("argument pattern "+p.op)
    const ts=ctor[p.op].slice(2)
    return "("+use("State")+"."+p.op+" "+p.args.map((a,i)=>pattern(a,ts[i])).join(" ")+")"
  }
  const call=use(r.mod)+"."+r.fn, name=use("Names")+"."+r.name
  const lhs=eq(r.lhs).args
  let app=call+" "+name, bind="",output="Val"
  if(r.fn==="peek"){
    app=call+" ("+use("State")+".entry "+name+") "+input("o","Nat")+" "+input("n","Nat")
    output="Nat"
  }else{
    if(r.mod==="Calls"){
      bind="(h : "+use("Calls")+".Here) → "
      const fields:string[]=[]
      for(const [key,t] of Object.entries(here)){
        if(!r.rhs.includes(key))continue
        const m=input(key,t)
        fields.push(key.slice(2)+" = "+m)
      }
      app+=fields.length?" (record h { "+fields.join("; ")+" })":" h"
      output="Next"
    }else if(r.mod==="Runtime"||r.mod==="Outside"){
      bind="(judge : "+use("Rows")+".Judge) (w : ℕ) → "
      app+=" judge w"
      if(r.mod==="Outside")output="Asked"
    }else if(r.mod==="Intrinsics"){
      bind="(judge : "+use("Rows")+".Judge) → "
      app+=" judge"
    }else throw Error("handler "+r.fn)
    if(r.fn!=="builtin"&&r.fn!=="intrinsic")app+=" "+input("t","Ty")
    app+=" "+pattern(lhs.at(-1)!,"Vec<Val>")
  }
  const result="Got<"+output+">"
  env.set("$heap",val("heap","State",true))
  const body=own(lower(rhs,env,result))
  const reads=body.includes("heap")
  if(reads)params.push("heap: &State")
  const s=reads?"heap.now":"s"
  const goal=bind+"(me : _) "+(reads?"":"(s : _) ")+"→ (result, "+s+") ≡ "+use("Verbs")+".perform me ("+app+") "+s
  const id=r.name==="typeof"?"type_of":r.name
  workers.push({origin:r.name,row:{...r,name:id},inputs,result,goal,reads})
  return emit("row_"+id,params.join(", "),result,goal,body)
}
