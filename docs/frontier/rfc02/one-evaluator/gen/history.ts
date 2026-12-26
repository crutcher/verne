// Some clause matrices compile to course-of-values recursion. Regenerate
// the structural part of the eliminator. Each leaf is an argument (a term),
// even if it just returns a variable or a nullary constructor.
import {T,arr,one,head,show,split,parse,bind,subst,fn,tail,j,list,option,unit,nat,data,ctors,body,sig} from "./core"
import {ty,type,name,after,domains} from "./types"
import {ids,abstraction,tag,fields,group} from "./alphabet"
import {Node,Ctx,node,quote,apply,uses,lams,call} from "./quote"
const base=(s:string)=>s.slice(0,s.lastIndexOf("."))+'"'
const isB=(x:T)=>typeof head(x)=="string"&&head(x).endsWith('.Below"')
const dep=(x:T):boolean=>typeof x=="string"?x.endsWith('.Below"'):x.some(dep)
export const helper=(k:string)=>sig.get(k)?.includes('.Below"')
const hist=(d:string)=>"History"+tail(d).replace("ℕ","Nat")
const below=(d:string)=>"Children"+tail(d).replace("ℕ","Nat")
function pattern(d:string,k:string,ps:string[]){
  if(d==list)return ps.length?ps.join(" ∷ "):"[]"
  if(d==nat)return ps.length?"suc "+ps.join(" "):"zero"
  return [name(k),...ps].join(" ")
}
const match=(x:string,motives:string[],cs:string[])=>"(elim "+x+" as "+motives.join(" ")+" [\n    "+cs.join("\n  | ")+"\n  ])"
const indexed=(d:string,x:string)=>[d,...(d==list?[x]:[])]
function result(m:T):T{
  const t=typeof m=="string"?body(m):m
  if(t[0]!="λ"||uses(t[2],t[1][0] as string))throw Error("nonconstant result "+show(m))
  return ty(t[2])
}
function table(d:string,xs:T[]){
  const ds=group(d),rs=xs.slice(d==list?1:0).map(result)
  const types=d==list?[ty(xs[0]),...rs]:rs
  return {ds,rs,types}
}
function info(b:T){return table(base(head(b)),arr(b).slice(1,-1))}
export function helperType(k:string){
  const xs=split(parse(sig.get(k)!),"→")
  const i=xs.findIndex(isB),b=xs[i],d=base(head(b)),{types,rs,ds}=info(b)
  return {d,params:xs.slice(0,i-1).map(ty),history:[hist(d),...types],r:rs[ds.indexOf(d)],b}
}
export function recursor(g:Ctx,dKey:string,args:T[]){
  const d=base(dKey),ds=group(d),i=ds.indexOf(d)
  const {types,rs}=table(d,args.splice(0,ds.length+(d==list?1:0)))
  const a=ids(types.length,"F"),r=a.slice(-ds.length)
  const shape=(as:T[],bs:T[])=>fn([...ds.map((x,j)=>fn([[hist(x),...as]],bs[j])),one(indexed(d,as[0] as string))],bs[i])
  const op=tag("tabulate"+tail(d).replace("ℕ","Nat"),shape(a,r),"tab"+hist(d)+" "+a.join(" "),a)
  const fs=args.splice(0,ds.length)
  fs.splice(i,0,fs.pop()!)
  for(const [j,f] of fs.entries()){
    if(f[0]=="λ"&&show(f[2])=="(#)")fs[j]=["λ",["unused"],["#"]]
  }
  return call(g,node(op,shape(types,rs)),[...fs,...args])
}
type Local={n:string,t:T,as:string,b?:T}
function at(b:T,path:string[]):T{
  let [, ...xs]=arr(b.at(-1)!),e=head(b.at(-1)!)
  const {ds,rs}=info(b)
  for(const p of path){
    const c=ctors.get(e)
    if(!c)throw Error("not a constructor "+e)
    const is=c.fields.flatMap((x,i)=>ds.includes(head(x))?[i]:[])
    const i=is[Math.floor(+p/2)]
    if(+p%2==0)return rs[ds.indexOf(head(c.fields[i]))]
    e=head(xs[i]); xs=arr(xs[i]).slice(1)
  }
  throw Error("bare history")
}
export const matrices = new Map<string, {full:T, expr:Expr, inputs:string[], key:string}>()
export type Expr = {id:number,env:string[]} | {scr:string,d:string,args:string[],arms:{c:string, fields:string[], locals:string[], tree:Expr}[]}
const aliases=new Map<string,string>()
export function matrix(k:string){
  const {d,params,history,r,b}=helperType(k)
  const leaves:Node[]=[]
  let index=0
  function get(g:Local[],n:string){const v=g.findLast(v=>v.n==n);if(!v)throw Error("structural variable "+n);return v}
  function word(g:Local[],t:T):string{
    if(typeof t=="string")return ctors.has(t)?pattern(ctors.get(t)!.owner,t,[]):get(g,t).as
    const c=ctors.get(head(t))!
    if(!c)throw Error("not structural "+show(t).slice(0,140))
    return "("+pattern(c.owner,c.key,t.slice(1).map(x=>word(g,x)))+")"
  }
  function binder(g:Local[],n:string,t:T,as="v"+index++):Local{
    return {n,as,t:isB(t)?unit:ty(t),b:isB(t)?t:undefined}
  }
  function motive(g:Local[],xs:T[]):string{
    if(!xs.length)throw Error("empty motive")
    const [x,...rest]=xs
    if(bind(x)){
      const y=binder(g,x[0] as string,x)
      return "("+y.as+" : "+type(y.t)+") → "+motive([...g,y],rest)
    }
    const a=isB(x)?[below(base(head(x))),...info(x).types.map(t=>type(t)),word(g,x.at(-1)!)].join(" "):type(ty(x))
    return a+(rest.length?" → "+motive(g,rest):"")
  }
  let expr:Expr
  function leaf(g:Local[],e:T,end:T){
    const vars:Local[]=[]
    function replace(t:T):T{
      if(typeof t=="string")return t
      if(t[0]=="."){
        const v=g.findLast(x=>x.n==t[1])
        if(v?.b){
          const path=t.slice(2) as string[],n="slot"+vars.length
          vars.push({n,as:v.as+"."+path.join("."),t:at(v.b,path)})
          return n
        }
      }
      return t.map(replace)
    }
    const value=replace(e)
    const env=g.filter(x=>!x.b&&uses(value,x.n)).concat(vars)
    const x=quote(env.map(v=>[v.n,v.t]),value,end)
    const n=leaves.push(lams(env.map(v=>v.t),x))-1
    expr={id:n,env:env.map(v=>v.as)}
    return ["p"+n,...env.map(v=>v.as)].join(" ")
  }
  function descend(g:Local[],e:T,end:T):string{
    if(!dep(e))return leaf(g,e,end)
    if(e[0]!="elim")throw Error("nested structure "+show(e).slice(0,165))
    const [_,scr,...xs]=arr(e),d=scr as string,ds=group(d)
    const a=d==list||d==option?ty(xs.shift()!):"A"
    const ms=xs.splice(0,ds.length),m=ms[ds.indexOf(d)]
    const n=m[1][0] as string
    const binding=binder(g,n,d),ts=split(m[2],"→")
    const mot="(λ "+binding.as+". "+motive([...g,binding],ts)+")"
    const cs:string[]=[]
    const arms:{c:string,fields:string[],locals:string[],tree:Expr}[]=[]
    for(const dd of ds)for(const c of data.get(dd)!){
      const branch=xs.shift()!
      if(dd!=d)continue
      const f=fields(c,a),ns=(branch[0]=="λ"?branch[1]:[]) as string[]
      const vs=f.ts.map((t,i)=>({n:ns[i],as:"v"+index++,t}))
      const p=f.pat.map((s,i)=>(head(f.raw[i])==d?s:"v"+i).replace(/[hv]\d+/g,z=>vs[f.vs.indexOf(z)].as))
      const pat=pattern(d,c.key,p)
      const constructor=one([c.key,...f.raw.map((_,i)=>ns[f.vs.indexOf("v"+i)])])
      const scope=[...g,...vs]
      const locals:Local[]=[]
      const substitutions=new Map<string,T>([[n,constructor]])
      for(const [i,v] of ns.slice(vs.length).entries()){
        const t=ts[i]
        if(!t)throw Error("lambda overflow "+show(ts))
        locals.push(binder(scope,v,subst(t,substitutions)))
        if(bind(t))substitutions.set(t[0] as string,v)
      }
      const rest=ts.slice(locals.length)
      const out=fn(rest.slice(0,-1).map(ty),ty(rest.at(-1)!))
      cs.push(pat+" ↦ "+abstraction(locals.map(x=>x.as),descend(scope.concat(locals),ns.length?branch[2]:branch,out)))
      arms.push({c:c.key,fields:f.raw.map((_,i)=>vs[f.vs.indexOf("v"+i)].as),locals:locals.map(v=>v.as),tree:expr})
    }
    expr={scr:word(g,xs[0]),d,args:xs.slice(1).map(x=>word(g,x)),arms}
    return [match(word(g,xs.shift()!),[mot],cs),...xs.map(x=>word(g,x))].join(" ")
  }
  let t=body(k)
  const ns=t[0]=="λ"?t[1] as string[]:[]
  if(ns.length)t=t[2]
  const outer=params.map((t,i)=>({t,n:ns[i],as:"u"+i}))
  const g:Local[]=[...outer]
  let rest:T[]=[],tailType=r
  if(t[0]=="let"){
    const e=t[3] as T[]
    g.push({n:"object",as:"z.0",t:unit},{n:"table",as:"z.1",t:unit,b})
    t=[...e,"object","table"]
  }else{
    const [x,h,...ns2]=ns.slice(params.length)
    rest=domains(r,ns2.length)
    tailType=after(r,ns2.length)
    g.push({n:x,as:"z.0",t:unit},{n:h,as:"z.1",t:unit,b},...ns2.map((n,i)=>({n,t:rest[i],as:"a"+i})))
  }
  const rhs=descend(g,t,tailType)
  const tp=fn([...params,history],r)
  const full=fn(leaves.map(l=>l.t),tp)
  const key=abstraction([...ids(leaves.length),...ids(params.length,"u"),"z",...ids(rest.length,"a")],rhs)
  if(!aliases.has(key))aliases.set(key,"matrix"+aliases.size)
  matrices.set(aliases.get(key)!,{full,expr:expr!,inputs:[...ids(leaves.length),...ids(params.length,"u"),"z",...ids(rest.length,"a")],key})
  return leaves.reduce(apply,node(tag(aliases.get(key)!,full,key),full))
}
