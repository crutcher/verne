// Lower the first-order fragment. The environment distinguishes a borrowed
// input from an owned temporary. Each occurrence can thus be used again.
import {eq, print, rows, source, signature, term, type Term} from "./source"

export const indent = (s:string) => s.replace(/^./gm,c=>"    "+c)
export const alias = (mod:string) => "j"+mod.split(".").at(-1)!.toLowerCase()
export const path = (mod:string) => mod.includes(".") ? mod : "julia."+mod
export const id = (s:string) => s.replaceAll("′","_id").replaceAll("'","_prime")
export const modules = new Set<string>()
export function use(mod:string) {modules.add(mod);return alias(mod)}
export const measures:string[]=[]
export const functions=new Map<string,{name:string,types:string[],moves?:boolean[]}>()
export const records=new Map<string,Map<string,string>>()
export const constructors=new Map<string,{type:string,code:string}>()
export const copies=new Set(["bool","u64","u8","Size","Ordering","Side"])
export const ty=(t:Term):string=>{
  const [a,b]=t.args
  switch(t.op){
    case "ℕ":return "Nat"
    case "Bool":return "bool"
    case "Vals":return "Vec<Cell>"
    case "Text":return "Vec<Nat>"
    case "List":return "Vec<"+ty(a)+">"
    case "×":return "("+ty(a)+", "+ty(b)+")"
    case "Option":return "Option<"+ty(a)+">"
    case "Do":return "Got<"+ty(a)+">"
    case "→":throw Error("higher-order parameter "+print(t))
    default:if(!t.args.length)return t.op
  }
  throw Error("unknown type "+print(t))
}
export function record(mod:string,k:string) {
  const type=ty(term(k))
  const fields=new Map<string,string>()
  for(const line of source(mod).split("pub record "+k+" : Type 0 where\n")[1].split("\n")) {
    const m=line.trimEnd().match(/^  pub (\w+) : (.*)$/)
    if(!m)break
    fields.set(m[1],ty(eq(m[2])))
  }
  if(!fields.size)throw Error(k)
  records.set(type,fields)
  const names=[...fields.keys()]
  return `#[derive(Drop)]
pub struct ${type} {
${[...fields].map(([n,t])=>"    pub "+n+": "+t+",").join("\n")}
}

impl Model for ${type} {
    ghost Value = { ${use(mod)}.${k} };
    ghost ${type} = { λ ${names.join(" ")}. record { ${names.map(n=>n+" = "+n).join("; ")} } };
}`
}

// Only nullary constructors use Copy. Fields of recursive State types
// already have their representation and model in transcribe.
export function enumeration(mod:string,k:string,names?:string[]) {
  const ns=names??source(mod).split("pub data "+k+" : Type 0 where\n")[1].split(/\n(?! )/)[0].trim().split(/\n/).flatMap(l=>l.trim().split(" : ")[0].split(" "))
  for(const n of ns)constructors.set(n,{type:k,code:k+"::"+n})
  return `#[derive(Clone, Copy, Drop)]
pub enum ${k} {
${ns.map(n=>"    "+n+",").join("\n")}
}

impl Model for ${k} {
    ghost Value = { ${use(mod)}.${k} };
${ns.map(n=>"    ghost "+n+" = { "+alias(mod)+"."+n+" };").join("\n")}
}`
}

export type Value={code:string,type:string,ref:boolean}
export type Env=Map<string,Value>
export const val=(code:string,type:string,ref=false):Value=>({code,type,ref})
const copyFn:Record<string,string> = {Ty:"copy_ty",Val:"copy_val",Ref:"copy_ref",Place:"copy_place",Cell:"copy_cell"}
export function own(x:Value):string {
  if(!x.ref)return x.code
  if(copies.has(x.type))return "(*"+x.code+")"
  if(copyFn[x.type])return copyFn[x.type]+"("+x.code+")"
  if(records.has(x.type))return copyRecord(x.type,x)
  if(x.type==="Vec<u8>")return "("+x.code+").to_vec()"
  if(x.type==="Vec<Cell>")return "copy_cells("+x.code+")"
  if(x.type==="Vec<Nat>")return "numbers("+x.code+")"
  if(x.type==="Vec<Option<Ty>>")return "type_list("+x.code+")"
  if(x.type==="Option<Ty>")return "maybe_type("+x.code+")"
  if(x.type.startsWith("Vec<"))throw Error("copy "+x.type)
  return "("+x.code+").clone()"
}
export const borrow=(x:Value) => x.ref ? x.code : "&"+x.code
export const pass=(x:Value) => copies.has(x.type)?own(x):borrow(x)
export const param=(type:string) => copies.has(type)?type:type.startsWith("Vec<")?"&["+type.slice(4,-1)+"]":"&"+type
export const model=(n:string,type:string) => n+(copies.has(type)?"":".now")
export const inputs=(ts:string[]) => ts.map((t,i)=>"p"+i+": "+param(t)).join(", ")
export const argsOf=(ts:string[]) => ts.map((t,i)=>model("p"+i,t)).join(" ")
export function emit(name:string,params:string,result:string,goal:string,body:string){
  return `pub fn ${name}(${params}) -> ${result}
    ensures { ${goal} }
{
${indent(body)}
}`
}
function projection(base:Value,field:string,want?:string) {
  if(base.type==="BorrowModule"&&field==="0"&&want==="Vec<u8>")return val("&"+base.code+".0","Vec<u8>",true)
  if(base.type==="BorrowModule"&&field==="1")return val(base.code+".1","u64")
  if(base.type==="Defs"&&field==="modules")return val("&("+base.code+").modules","Vec<Module>",true)
  if(base.type==="Defs"&&field==="types")return val("&("+base.code+").decls","Vec<Decl>",true)
  if(base.type==="BorrowDecl"&&field==="home")return val("Nat::from_u64("+base.code+".home)","Nat")
  if((base.type==="BorrowDecl"&&field==="name")||(base.type==="BorrowModule"&&field==="0"))return val("text(&"+base.code+"."+field+")","Vec<Nat>")
  const t=records.get(base.type)?.get(field)
  if(!t)throw Error(base.type+"."+field)
  const access="("+base.code+")."+field
  return copies.has(t)?val(access,t):val("&"+access,t,true)
}
function copyRecord(type:string,base?:Value,values=new Map<string,Value>()) {
  const fields=records.get(type)!
  return type+" { "+[...fields.keys()].map(n=>{
    const field=values.get(n)??(base && projection(base,n))
    if(!field)throw Error("missing "+n)
    return n+": "+own(field)
  }).join(", ")+" }"
}
export type Extension = (x:Term,env:Env,want?:string)=>Value|undefined
export const extensions:Extension[]=[]
export function lower(x:Term,env:Env,want?:string):Value {
  const {op,args}=x
  const [a,b,c]=args
  const v=(i:number,t?:string)=>lower(args[i],env,t)
  const arg=(i:number,t?:string)=>own(v(i,t))
  const ref=(i:number)=>borrow(v(i))
  if(env.has(op)&&!args.length)return env.get(op)!
  if(op==="true"||op==="false")return val(op,"bool")
  if(op==="zero"||/^\d+$/.test(op)){
    const n=op==="zero"?"0":op
    if(BigInt(n)>=1n<<64n)throw Error("literal needs limbs")
    if(want==="u64")return val(n,want)
    return val(n==="0"?"Nat::zero()":"Nat::from_u64("+n+")","Nat")
  }
  if(op==="[]")return val("Vec::new()",want??"Vec<Val>")
  if(op==="∷") {
    const head=v(0)
    return val("cons("+own(head)+", "+arg(1)+")","Vec<"+head.type+">")
  }
  if(op===","){
    const l=v(0),r=v(1)
    return val("("+own(l)+", "+own(r)+")","("+l.type+", "+r.type+")")
  }
  if(op==="each"&&functions.has("each_"+a.op))return lower(term("each_"+a.op,b),env,want)
  if(op==="none")return val("None",want??"Option<Ty>")
  if(op==="some"){ const r=v(0);return val("Some("+own(r)+")","Option<"+r.type+">") }
  if(op==="elim"){
    const scrutinee=v(0)
    if(!scrutinee.type.startsWith("Option<"))throw Error("elim on "+scrutinee.type)
    const cases=args.slice(1).map(t=>({ps:[t.args[0]],body:t.args[1],env:new Map(env)}))
    if(!want)throw Error("elim needs result type")
    return val(matrix([scrutinee],cases,want,env.size+10),want)
  }
  if(op==="nth"&&["Vec<Module>","Vec<Decl>"].includes(v(0).type)){
    const xs=v(0), i=v(1), dest="Option<Borrow"+xs.type.slice(4,-1)+">"
    const ix=i.type==="u64"?"&Nat::from_u64("+own(i)+")":borrow(i)
    return val("at("+borrow(xs)+", "+ix+")",dest)
  }
  if(op==="len"&&v(0).type.startsWith("Vec<"))return val("count("+ref(0)+")","Nat")
  if(op==="join"&&v(0).type==="Vec<Nat>")return val("joined("+ref(0)+", "+arg(1)+")","Vec<Nat>")
  if(op==="bind"&&!env.has("$heap")){
    const vars=new Map(env)
    vars.set(a.op,val("success",want!.slice(4,-1)))
    return val("match "+arg(1)+" {\n    Got::Got(success) => "+own(lower(c,vars,want))+",\n    Got::Stopped(w) => Got::Stopped(w),\n    Got::Threw(e) => Got::Threw(e),\n}",want!)
  }
  if(op==="let"){
    const local=new Map(env), init=v(1)
    const names=a.op===","?a.args.map(t=>t.op):[a.op]
    const ts=a.op===","?init.type.slice(1,-1).split(/, (?![^()]*\))/):[init.type]
    const ns=names.map(n=>"v_"+id(n))
    names.forEach((n,i)=>local.set(n,ts[i]==="Nat"?val("&"+ns[i],"Nat",true):val(ns[i],ts[i])))
    const body=lower(c,local,want)
    return val("{\n"+indent("let "+(ns.length===1?ns[0]:"("+ns.join(", ")+")")+" = "+own(init)+";\n"+own(body))+"\n}",body.type)
  }
  if(op==="cond"){
    const guard=arg(0), yes=v(1,want), no=v(2,want??yes.type)
    return val("if "+guard+" { "+own(yes)+" } else { "+own(no)+" }",yes.type)
  }
  if(op==="record"){
    const base=a.op==="_"?undefined:v(0)
    const type=base?.type??want
    if(!type||!records.has(type))throw Error("record type")
    const fields=new Map(args.slice(1).map(t=>[t.op,lower(t.args[0],env,records.get(type)!.get(t.op))]))
    return val(copyRecord(type,base,fields),type)
  }
  if(op.includes(".")&&env.has(op.split(".")[0])){
    const [n,field]=op.split(".")
    return projection(env.get(n)!,field,want)
  }
  if(op==="not")return val("!("+arg(0)+")","bool")
  if(op==="&&"||op==="||")return val("("+arg(0)+" "+op[0]+" "+arg(1)+")","bool")
  if(op==="suc")return val("("+ref(0)+").add(&Nat::from_u64(1))","Nat")
  if(op==="^"&&a.op==="2")return val("power_two("+ref(1)+")","Nat")
  if((op==="ltb"||op==="eqb")&&["u64","u8"].includes(v(0).type)&&v(0).type===v(1).type)return val("("+arg(0)+(op==="ltb"?" < ":" == ")+arg(1)+")","bool")
  if(["*","/","%"].includes(op)&&b.op==="^"&&b.args[0].op==="2"){
    const operation=op==="*"?"left":op==="/"?"right":"low"
    return val(operation+"("+ref(0)+", "+borrow(lower(b.args[1],env))+")","Nat")
  }
  if(op==="eqb"&&v(0).type==="u64")return val("Nat::from_u64("+arg(0)+").equal("+ref(1)+")","bool")
  const method:Record<string,string>={"+":"add","*":"mul",bit_or:"or",bit_xor:"xor",bit_and:"and",eqb:"equal",ltb:"less"}
  if(method[op])return val("("+ref(0)+")."+method[op]+"("+ref(1)+")",["eqb","ltb"].includes(op)?"bool":"Nat")
  if(op==="leb")return val("!("+ref(1)+").less("+ref(0)+")","bool")
  const lib:Record<string,string>={"-":"minus","/":"quotient","%":"modulo",min:"minimum",max:"maximum",log2:"logarithm"}
  if(lib[op])return val(lib[op]+"("+args.map((_,i)=>ref(i)).join(", ")+")","Nat")
  const ctor=constructors.get(op.split(".").at(-1)!)
  if(ctor&&!args.length)return val(ctor.code,ctor.type)
  if(op==="width"&&args.length===2) return val("width("+ref(0)+", "+ref(1)+")","Nat")
  const f=functions.get(op==="same"&&v(0).type==="Vec<u8>"?"bytes_same":op)
  if(f&&args.length===f.types.length-1){
    return val(f.name+"("+args.map((_,i)=>{const a=v(i,f.types[i]);if(a.type!==f.types[i])throw Error("no "+op+" at "+a.type);return f.moves?.[i]?own(a):pass(a)}).join(", ")+")",f.types.at(-1)!)
  }
  for(const ext of extensions){
    const r=ext(x,env,want)
    if(r)return r
  }
  throw Error("no lowering for "+op)
}

// A structural function gets one size declaration. Its recursive call
// already supplies the induction hypothesis to the default tactic.
function proofType(t:string):string{
  if(t==="Nat"||t==="u8")return "ℕ"
  if(t==="bool")return "Bool"
  if(t.startsWith("Vec<"))return "(List "+proofType(t.slice(4,-1))+")"
  if(t.startsWith("Option<"))return "(Option "+proofType(t.slice(7,-1))+")"
  if(t==="Layout")return "Layout"
  if(t==="Cell")return "Cell"
  if(t==="Datum")return "Datum"
  return t
}
export function measure(name:string,params:string[],i:number) {
  const args=params.map((t,j)=>"p"+j)
  const ps=params.map(t=>(copies.has(t)?"":"RefValue ")+proofType(t))
  const dec=(params[i].startsWith("Vec<")?"length ":params[i]==="Ty"?"size_ty ":"")+args[i]+".now"
  measures.push("abbrev pub rows-"+name+"-size : "+ps.join(" → ")+" → ℕ\nrows-"+name+"-size "+args.join(" ")+" = "+dec)
}
export function declare(mod:string,fn:string){
  const types=signature(mod,fn).map(ty)
  const name=alias(mod).slice(1)+"_"+id(fn)
  functions.set(fn,{name,types})
  return {name,types}
}
type Clause={ps:Term[],body:Term,env:Env}
const ctors:Record<string,[string,...string[]]>={
  union:["Ty::Union","Box<Ty>","Box<Ty>"],var:["Ty::Var","Box<Var>"],vararg:["Ty::Vararg","Box<Ty>"],
  item:["Val::Item","Ty","Ref","u64"],ptr:["Val::Ptr","Ty","Place","u64"],
  placed:["Val::Placed","Ty","Place","u64"],
  def:["Val::Def","Ty","u64"],struct:["Val::Struct","Ty","Vec<Cell>"],
  named:["Ty::Named","u64","Vec<Cell>"],every:["Ty::Every","Box<Var>","Box<Ty>"],
  type:["Ty::Type","Box<Val>"],only:["Ty::Only","Box<Val>"],
  varargs:["Ty::Varargs","Box<Ty>","Box<Val>"],
  typ:["Val::Typ","Ty"],bits:["Val::Bits","Ty","Nat"],some:["Some","Val"],none:["None"],
  sym:["Val::Sym","Vec<u8>"],ref:["Val::Ref","Ty","Ref"],
  "S.bytes":["Datum::Bytes","Vec<u8>"],number:["Datum::Number","u64"],
  "S.file_value":["Datum::FileValue","Val"],"S.file_result":["Datum::FileResult","Val"],file_result:["Datum::FileResult","Val"],
  write:["Request::Write","u64","Vec<u8>"],read:["Request::Read","u64","u64"],
  clock:["Request::Clock"],event:["Request::Event"],entropy:["Request::Entropy","u64"],
  system:["Request::System","Vec<u8>","Vec<Datum>"],
}
const variant=(p:Term)=>["∷","[]","suc","zero"].includes(p.op)||ctors[p.op]||constructors.has(p.op.split(".").at(-1)!)

// At each split we keep wildcard clauses in source order. Rows refining
// the same constructor share the outer match.
export function matrix(cols:Value[],cs:Clause[],ret:string,depth=0):string {
  const first=cs[0]
  if(cols.length!==first.ps.length)throw Error("arity mismatch")
  const i=first.ps.findIndex(variant)
  if(i===-1){
    first.ps.forEach((p,j)=>{
      if(p.args.length)throw Error("pattern "+p.op)
      first.env.set(p.op,cols[j])
    })
    return own(lower(first.body,first.env,ret))
  }
  const col=cols[i], src=col.code
  const tags=[...new Set(cs.map(c=>c.ps[i]).filter(variant).map(p=>p.op))]
  const rest=<T>(xs:T[])=>xs.filter((_,j)=>j!==i)
  function branch(tag:string,bindings:Value[]){
    const arms:Clause[]=[]
    for(const clause of cs){
      const p=clause.ps[i], env=new Map(clause.env)
      if(!variant(p)){
        env.set(p.op,col)
        arms.push({...clause,env,ps:[...rest(clause.ps),...bindings.map(()=>term("_"))]})
      }else if(p.op===tag)arms.push({...clause,env,ps:[...rest(clause.ps),...p.args]})
    }
    return matrix([...rest(cols),...bindings],arms,ret,depth+1)
  }
  if(tags.includes("zero")){
    const n="pred"+depth
    return "if "+src+".is_zero() {\n"+indent(branch("zero",[]))+"\n} else {\n    let "+n+" = "+src+".sub(&Nat::from_u64(1));\n"+indent(branch("suc",[val(n,"Nat")]))+"\n}"
  }
  const list=tags.includes("∷")||tags.includes("[]")
  const arms:string[]=[]
  if(cs.some(c=>!variant(c.ps[i]))&&!(list&&tags.length===2))tags.push("_")
  for(const tag of tags){
    let [pat,...ts]=ctors[tag]??[constructors.get(tag.split(".").at(-1)!)?.code??tag]
    if(tag==="some"&&col.type.startsWith("Option<"))ts=[col.type.slice(7,-1)]
    if(tag==="[]")pat="None"
    if(tag==="∷"){pat="Some";ts=[col.type.slice(4,-1),col.type]}
    const fields=ts.map((t,j)=>val("f"+depth+"_"+j,t,tag!=="some"||col.ref||col.type==="Cell"||t.startsWith("Borrow")))
    const names=fields.map(x=>x.code).join(", ")
    if(names)pat+=tag==="∷"?"(("+names+"))":"("+names+")"
    arms.push(pat+" => "+branch(tag,fields.map(v=>v.type.startsWith("Box<")?val("&**"+v.code,v.type.slice(4,-1),true):v))+",")
  }
  return "match "+src+(list?".split_first()":"")+" {\n"+indent(arms.join("\n"))+"\n}"
}
// Vals is the linked representation of a list of optional values.
// Reuse the list decision tree and put pack_cells on both boundaries.
function cells(p:Term):Term{
  if(p.op==="struct")return term(p.op,p.args[0],cells(p.args[1]))
  if(p.op==="empty")return term("[]")
  if(p.op==="gap")return term("∷",term("none"),cells(p.args[0]))
  if(p.op==="more")return term("∷",term("some",p.args[0]),cells(p.args[1]))
  return p
}
// A local helper with one equation can be applied by local bindings.
function bodyOf(s:string):Term{
  const [main,local]=s.split(/\n +where\n/)
  if(!local)return eq(s)
  const m=local.trim().match(/^(\w+) : [^\n]+\n +(\1 [^=]+) = ([^\n]+)$/)
  if(!m)throw Error("local definitions")
  const pats=eq(m[2]).args
  function expand(x:Term):Term{
    const args=x.args.map(expand)
    if(x.op!==m![1])return term(x.op,...args)
    return pats.reduceRight((acc,p,i)=>term("let",p,args[i],acc),eq(m![3]))
  }
  return expand(eq(main))
}
export function definitionOf(mod:string,fn:string,special?:{name:string,types:string[]}){
  const {name,types}=special??declare(mod,fn)
  const ts=types.slice(0,-1), ret=types.at(-1)!
  const cases=rows(mod,fn).map(r=>({ps:eq(r.lhs).args.map(cells),body:bodyOf(r.rhs),env:new Map()}))
  if(!cases.length)throw Error("no top-level equation")
  const i=cases[0].ps.findIndex(variant)
  const moves=ts.map((t,j)=>t.startsWith("Vec<")&&j!==i&&cases.every(c=>!c.ps[j]?.args.length)&&!cases.some(c=>print(c.body).includes(fn+" ")))
  functions.set(special?.name??fn,{name,types,moves})
  const cols=ts.map((t,j)=>val("p"+j,t,!copies.has(t)&&!moves[j]))
  const body=matrix(cols,cases,ret)
  if(body.includes(name+"("))measure(name,ts,i)
  const params=ts.map((t,j)=>"p"+j+": "+(moves[j]?t:param(t))).join(", ")
  const sig=signature(mod,fn)
  const app=use(mod)+"."+fn+cols.map((p,j)=>sig[j].op==="Vals"?" ("+use("Types")+".pack_cells "+p.code+".now)":" "+(p.ref?p.code+".now":p.code)).join("")
  if(signature(mod,fn).at(-1)!.op==="Vals"){
    return emit(name,params,ret,use("Types")+".pack_cells result ≡ "+app,body)
  }
  const goal=ret.startsWith("Got<")?"(me : _) (s : _) → (result, s) ≡ "+use("Verbs")+".perform me ("+app+") s }\n    ensures normal { "+app+" ≡ specs.done result":"result ≡ "+app
  return emit(name,params,ret,goal,body)
}

// Specialise List.map at a named function or constructor. Compile the
// original recursion after substituting the function parameter.
export function each(mod:string,op:string,input:string,output:string){
  const name="each_"+op,ts=["Vec<"+input+">"],ret="Vec<"+output+">"
  functions.set(name,{name,types:[...ts,ret]})
  const cases=rows("Lists","each").map(r=>{
    const [f,p]=eq(r.lhs).args
    function subst(t:Term):Term{
      if(t.op==="each"&&t.args[0].op===f.op)return term(name,subst(t.args[1]))
      return term(t.op===f.op?op:t.op,...t.args.map(subst))
    }
    return {ps:[p],body:subst(eq(r.rhs)),env:new Map()}
  })
  const body=matrix([val("p0",ts[0],true)],cases,ret)
  measure(name,ts,0)
  return emit(name,inputs(ts),ret,"result ≡ "+use("Lists")+".each "+use(mod)+"."+op+" p0.now",body)
}
