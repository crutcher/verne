import {T,show,parse,arr,split,bind,one,subst,sig,body,fn,isType,j,un,tail,nat,str,char,list,option,bool,unit} from "./core"
export const ref=j("State.Ref"), side=j("Maps.Side"), ordering='"Prim.Native.Nat.Ordering"'
export const score=j("Specific.Score"), six:T=["×",nat,nat,bool,bool,bool,bool]
export const mods=new Map<string,string>()
const primitive:Record<string,string>={[nat]:"ℕ",[str]:"String",[char]:"Char",[list]:"List",[option]:"Option",[unit]:"(Unit {0})",[bool]:"Bool",[ordering]:"Ordering"}
export function name(k:string){
  if(!k.startsWith('"'))return k
  if(k in primitive)return primitive[k]
  const base=un(k).split(".").slice(0,-1).join(".")
  const alias="J"+base.replaceAll(".","_")
  mods.set(base,alias)
  return alias+"."+tail(k)
}
export const imports=()=>[...mods].map(([k,v])=>"use "+k+" as "+v).join("\n")
export const header = [
  "from Prim.Native.Nat use ℕ, Ordering","from Prim.Native.Char use Char","from Prim.Native.String use String",
  "from std.List use List","from std.Bool use Bool, false, true","from std.Option use Option"
].join("\n")
export function ty(x:T):T{
  const parts=split(x,"→")
  if(parts.length>1)return fn(parts.slice(0,-1).map(ty),ty(parts.at(-1)!))
  const prod=split(x,"×")
  if(prod.length>1)return ["×",...prod.map(ty)]
  if(bind(x))return ty(one((x as T[]).slice(2)))
  const [k,...xs]=arr(x) as [string,...T[]]
  if(k==score)return six
  if(isType(k)){
    const b=body(k)
    if(b[0]=="λ")return ty(subst(b[2],new Map((b[1] as string[]).map((n,i)=>[n,xs[i]]))))
    return ty(b)
  }
  return one([k,...xs.map(ty)])
}
export function type(t:T,mc=false):string{
  if(mc){
    const [k,...xs]=arr(t) as [string,...T[]]
    const names:Record<string,string>={A:"natT",[nat]:"natT",[ref]:"refT",[side]:"sideT",[ordering]:"orderT",[bool]:"boolT",[list]:"listT",[option]:"optionT","→":"arr","×":"prod",[unit]:"unitT"}
    if(!(k in names))throw Error("machine type "+show(t))
    return xs.length?"(M."+names[k]+" "+xs.map(x=>type(x,true)).join(" ")+")":"M."+names[k]
  }
  if(typeof t=="string")return name(t)
  if(t[0]=="→"||t[0]=="×")return "("+t.slice(1).map(x=>type(x)).join(" "+t[0]+" ")+")"
  return "("+t.map(x=>type(x)).join(" ")+")"
}
export type Sig = {type:T,params:Map<number,string>,tvars:string[],arity:number}
const signatures=new Map<string,Sig>()
export function signature(k:string):Sig{
  if(signatures.has(k))return signatures.get(k)!
  const xs=split(parse(sig.get(k)!),"→"),params=new Map<number,string>()
  const types=xs.filter((x,i)=>{
    if(bind(x)&&x[2]=="Type"){params.set(i,x[0] as string); return false}
    return true
  })
  const out={params,tvars:[...params.values()],arity:xs.length-1,type:fn(types.slice(0,-1).map(ty),ty(types.at(-1)!))}
  signatures.set(k,out)
  return out
}
export const domain=(t:T):T=>{if(t[0]!="→")throw Error("expected arrow "+show(t));return t[1]}
export const after=(t:T,n=1):T=>{for(let i=0;i<n;i++){domain(t);t=t[2]}return t}
export const domains=(t:T,n:number):T[]=>Array.from({length:n},(_,i)=>domain(after(t,i)))
