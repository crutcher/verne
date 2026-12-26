import {selected,decide,hold,force} from "./lazy"
import {helper,matrix,recursor,helperType} from "./history"
// Bidirectional quotation. Read type arguments on core definitions, infer
// the (unprinted) arguments on constructors from the expected result type.
import {T,arr,show,subst,fn,j,tail,nat,char,str,unit,list,bool,head,parse,body,raw,ctors,records,data,generic,callable} from "./core"
import {type,ty,after,domain,domains,signature,ordering,score} from "./types"
import {indexedFold,intro,nativeOp,recordTag,tuple,tag,fold,fields,group,stored,deferred} from "./alphabet"

export type Node={label:string,t:T,kids:Node[],params:T[]}
export const node=(label:string,t:T,kids:Node[]=[],params:T[]=[]):Node=>({label,t,kids,params})
export type Ctx=[string,T][]
const arrow=(a:T,b:T)=>fn([a],b)
export function apply(a:Node,b:Node){return node("app",after(a.t),[a,b])}
export const lams=(ts:T[],b:Node)=>ts.reduceRight((x,t)=>node("lam",arrow(t,x.t),[x]),b)
const ensure=(x?:T):T=>{if(x==null)throw Error("needs expected type");return x}
export function lamParts(ns:string[],b:T):T{return ns.length?["λ",ns,b]:b}
export function variable(g:Ctx,k:string){
  const i=g.findLastIndex(([n])=>n==k)
  if(i<0)throw Error("unbound "+k)
  return node("#"+(g.length-i-1),g[i][1])
}
const prim=(k:string)=>tail(k)=="log2"?arrow(nat,nat):fn([nat,nat],tail(k)=="compare"?ordering:nat)
export function call(g:Ctx,f:Node,args:T[]):Node{
  for(const a of args)f=apply(f,quote(g,a,domain(f.t)))
  return f
}
function project(x:Node,f:string):Node{
  const d=head(x.t)
  if(d=="×"){
    const n=Number.isNaN(+f)?records.get(score)!.findIndex(x=>x.key==f):Number(f),ts=arr(x.t).slice(1)
    return apply(node(tuple(ts.length,n),arrow(x.t,ts[n])),x)
  }
  const field=records.get(d)?.find(z=>z.key==f)
  if(!field)throw Error("missing ."+f+" on "+show(x.t))
  return apply(node(recordTag(d,f),arrow(x.t,ty(field.ty))),x)
}
// The second answer can contain another entire search. Use the same
// three arms as Choice.or_try at a motive with a delayed argument.
// The equation against the original caller checks the expansion.
function alternatives(first:Node,second:Node){
  const a=j("Choice.Answer"),binders:T=[list,j("Choice.Binder")],text:T=[list,nat]
  const arg:T=["delayT",a],r=arrow(arg,a)
  const way=node(intro(j("Choice.way")),fn([binders,arg],a))
  const rest=apply(node("#1",r),node("#0",arg))
  const yes=lams([binders,a,r,arg],apply(apply(way,node("#3",binders)),hold(rest)))
  const next=force(node("#0",arg))
  const no=lams([arg],next)
  const unsure=node(j("Choice.or_unclear"),fn([text,a],a))
  const unclear=lams([text,arg],apply(apply(unsure,node("#1",text)),next))
  return apply(selected(a,unit,r,[yes,no,unclear],first),hold(second))
}
function expression(g:Ctx,k:string,xs:T[],expected?:T):Node{
  if(g.some(([n])=>k==n))return call(g,variable(g,k),xs)
  if(k=="\\nat")return node("S.lit "+xs[0],nat)
  if(k=="\\string")return node(tag("literal",str,"w0",[],["String"])+" "+xs[0],str)
  if(k=="λ"){
    const ns=xs[0] as string[],t=ensure(expected)
    const ts=domains(t,ns.length)
    const h:Ctx=ns.map((n,i)=>[n,ts[i]])
    return lams(ts,quote(g.concat(h),xs[1],after(t,ns.length)))
  }
  if(k=="let"){
    const [n,ann,e,b]=xs
    if(!uses(b,n as string))return quote(g,b,expected)
    const a=ty(ann)
    const h=quote(g,e,a)
    const y=quote([...g,[n as string,a]],b,expected)
    return apply(lams([a],y),h)
  }
  if(k=="the")return call(g,quote(g,xs[1],ty(xs[0])),xs.slice(2))
  if(k=="."){
    let x=quote(g,xs[0])
    for(const f of xs.slice(1))x=project(x,f as string)
    return x
  }
  if(k=='"Prim.tt"')return node(recordTag(unit),unit)
  if(k=="#"){
    let t=ensure(expected)
    if(t[0]=="×"){
      const ts=arr(t).slice(1)
      return call(g,node(tuple(ts.length),fn(ts,t)),xs.map(x=>x[1]))
    }
    const fs=records.get(head(t))
    if(!fs)throw Error("record "+show(t))
    return call(g,node(recordTag(head(t)),fn(fs.map(f=>ty(f.ty)),t)),fs.map(f=>xs.find(x=>x[0]==f.key)![1]))
  }
  if(k=="elim"){
    const d=xs.shift() as string, a=generic.has(d)?ty(xs.shift()!):"A"
    const ds=group(d)
    const ms=xs.splice(0,ds.length)
    const m=ms[ds.indexOf(d)]
    if(m[0]!="λ")throw Error("motive "+show(m))
    const r=ty(m[2])
    if(d==char){
      const b=xs.shift()!
      if(b[0]!="λ"||uses(b[2],b[1][1] as string))throw Error("uses scalar proof")
      return call(g,node(fold(char),fn([arrow(nat,r),char],r)),[["λ",[b[1][0]],b[2]],...xs])
    }
    let args:T[]=[]
    for(const dd of ds){
      const bs=xs.splice(0,data.get(dd)!.length)
      if(d==dd)args=bs
    }
    const ts=data.get(d)!.map(c=>fn(fields(c,a,r).ts,r))
    const t=fn([...ts,generic.has(d)?[d,a]:d],r)
    if(d==list&&uses(m,score)){
      const vars=["D","below","more"]
      const indices=vars.map(n=>variable(g,n).t)
      return call(g,node(indexedFold(t,indices,head(r[1])==list),fn(indices,t)),[...vars,...args,...xs])
    }
    if (d!=j("Verbs.Do") && ts.some((v,i)=>!fields(data.get(d)![i],a,r).ts.length)) {
      const arms=args.map((b,i)=>quote(g,b,ts[i]))
      const scr=xs.length?quote(g,xs.shift()!,generic.has(d)?[d,a]:d):undefined
      return call(g,selected(d,a,r,arms,scr),xs)
    }
    return call(g,node(fold(d),t),[...args,...xs])
  }
  if(ctors.has(k)){
    const c=ctors.get(k)!
    let t=ty(c.ty)
    if(generic.has(c.owner)){
      let out=ensure(expected)
      while(out[0]=="→")out=out[2]
      if(head(out)!=c.owner)throw Error("expected "+c.owner+" saw "+show(out))
      t=subst(t,new Map([["A",out[1]]]))
    }
    if(deferred(k)){
      if(xs.length!==2)throw Error("expected both fields of "+k)
      const args=domains(t,2),make=node(intro(k),fn(stored(k,args),c.owner))
      return apply(apply(make,quote(g,xs[0],args[0])),hold(quote(g,xs[1],args[1])))
    }
    return call(g,node(intro(k),t),xs)
  }
  if(nativeOp(k))return call(g,node(intro(k),prim(k)),xs)
  if(k.endsWith('.rec_below"'))return recursor(g,k,xs)
  if(helper(k)){const {params,history,r}=helperType(k);return call(g,node(k,fn([...params,history],r)),xs)}
  if(callable(k)){
    const s=signature(k),m=new Map<string,T>()
    xs=xs.filter((x,i)=>{
      if(!s.params.has(i))return true
      m.set(s.params.get(i)!,ty(x))
      return false
    })
    if(m.size!=s.params.size)throw Error("missing type for "+k)
    if(k==j("Choice.or_try") && xs.length==2){
      const a=j("Choice.Answer")
      return alternatives(quote(g,xs[0],a),quote(g,xs[1],a))
    }
    const mode=[j("Specific.decide"),j("Specific.both"),j("Specific.either")].indexOf(k)
    if(mode>=0&&xs.length==(mode?2:3)){
      const v=j("Rows.Verdict"),[b,y,n]=xs.map(x=>quote(g,x,v))
      return decide(v,[list,nat],b,mode==2?node("X.makeRows_holds",v):y,mode==1?node("X.makeRows_fails",v):mode==2?y:n)
    }
    if(k=='"std.Bool.cond"' && xs.length>=3){
      const a=[...m.values()][0], ts=[bool,a,a]
      return call(g,node("choose",a,xs.splice(0,3).map((x,i)=>quote(g,x,ts[i]))),xs)
    }
    if((k=='"std.Bool.◌&&◌"'||k=='"std.Bool.◌||◌"')&&xs.length==2)
      return node(k.includes("&")?"both":"either",bool,xs.map(x=>quote(g,x,bool)))
    return call(g,node(k,subst(s.type,m),[],Array.from(m.values())),xs)
  }
  throw Error("unsupported "+k)
}
export function uses(t:T,x:string):boolean{
  if(typeof t=="string")return t==x
  return t.some(y=>uses(y,x))
}
export function quote(g:Ctx,t:T,expect?:T):Node{
  if(Array.isArray(t)&&Array.isArray(t[0]))return call(g,quote(g,t[0]),t.slice(1))
  const [k,...xs]=arr(t)
  const n=expression(g,k as string,xs,expect)
  if(expect && show(n.t)!=show(expect))throw Error("expected "+show(expect)+" got "+show(n.t)+" at "+String(k))
  return n
}
export function compile(k:string):Node{
  if(helper(k))return matrix(k)
  const s=signature(k)
  let t=body(k)
  if(lifted.has(k))return quote([],specialize(k),s.type)
  if(k.startsWith('"julia.Unicode.')&&raw.get(k)!.length>30000){
    const txt=literal(t),kind=((s.type[1][0]=="×")?"tuple"+s.type[1].length:"num")
    return node(tag("list"+kind,s.type,"w0",[],[type(s.type)])+" "+txt,s.type)
  }
  if(s.params.size){
    if(t[0]!="λ")throw Error("no λ for "+k)
    const m=new Map<string,T>()
    const ns=(t[1] as string[]).filter((x,i)=>{
      if(!s.params.has(i))return true
      if(x!=s.params.get(i))m.set(x,s.params.get(i)!)
      return false
    })
    t=lamParts(ns,subst(t[2],m))
  }
  return quote([],t,s.type)
}

// Two matches return a polymorphic function. Move its type parameter
// out of the eliminator. This needs a case proof, not just conversion.
export const lifted=new Set([j("TypeRows.counted"),j("Globals.named_in")])
function specialize(k:string):T{
  return parse(raw.get(k)!.replaceAll("A'","A").replaceAll("(A : Type 0) → ","").replaceAll(" A go"," go"))
}

// Literal compression only for closed first-order data. Never quote an
// identifier into a literal. Every interior node is checked here.
function literal(t:T):string{
  if(t=='"std.Bool.true"'||t=='"std.Bool.false"')return tail(t)
  if(t[0]=="\\nat")return t[1] as string
  if(t[0]=="#")return "("+arr(t).slice(1).map(pair=>literal(pair[1])).join(", ")+")"
  const xs:string[]=[]
  while(t[0]=='"std.List.Defs.◌∷◌"'){xs.push(literal(t[1]));t=t[2]}
  if(t!='"std.List.Defs.[]"')throw Error("not literal "+show(t).slice(0,60))
  return xs.length?"[ "+xs.join(", ")+" ]":"[]"
}
