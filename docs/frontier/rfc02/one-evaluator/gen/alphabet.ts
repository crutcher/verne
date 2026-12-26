// A table of typed introductions, projections and structural eliminators.
// No definition bodies are referenced in this table.
import {T,Ctor,head,fn,subst,j,un,tail,nat,str,char,list,option,bool,unit,generic,family,data,records,ctors} from "./core"
import {ty,name,type,header,imports,ref,side,ordering,score} from "./types"

const isSmall=new Map<string,string>()
for(const [mod,entries] of Object.entries({
  "Prim.Native.Nat":"zero:lit suc:succ ◌+◌:addN ◌-◌:subN ◌*◌:mulN ◌/◌:divN ◌%◌:modN ◌^◌:powN max:maxN min:minN bit_xor:xorN bit_and:andN bit_or:orN log2:logN compare:cmpN lt:ltO eq:eqO gt:gtO",
  "std.List.Defs":"[]:nil ◌∷◌:cons","std.Option":"none:nothing some:just","std.Bool":"false:falseB true:trueB",
  "julia.State":"start:startR made:madeR","julia.Maps":"before:beforeS here:hereS after:afterS"
})){
  for(const entry of entries.split(" ")){
    const [k,v]=entry.split(":")
    isSmall.set('"'+mod+'.'+k+'"',v)
  }
}
const smallFolds=new Map([nat,list,option,ref,side,bool,ordering].map((k,i)=>[k,"fold"+["Nat","List","Option","Ref","Side","Bool","Ordering"][i]]))
export const ids=(n:number,p="p")=>Array.from({length:n},(_,i)=>p+i)
export const abstraction=(xs:string[],e:string)=>xs.length?"λ "+xs.join(" ")+". "+e:e
export const stem=(d:string)=>un(d).replace(/^julia\./,"").replaceAll(".","_")
export const tab=new Map<string,{params:string[],ty:string,fields:string[],rhs:string}>()
export function tag(k:string,t:T,rhs:string,params:string[]=[],fields:string[]=[]){
  tab.set(k,{params,ty:type(t),fields,rhs})
  return "X."+k
}
export function intro(k:string){
  if(isSmall.has(k))return "S."+isSmall.get(k)+(tail(k)=="zero"?" 0":"")
  const c=ctors.get(k)!, d=c.owner
  if(d==j("Names.Foreign")&&!c.fields.length||data.get(d)!.every(b=>!b.fields.length))return tag("enum"+stem(d),d,"w0",[],[type(d)])+" "+name(k)
  return tag("make"+stem(k),ty(c.ty),name(k),generic.has(d)?["A"]:[])
}
export const nativeOp=(k:string)=>isSmall.has(k)
export function tuple(n:number,i?:number){
  if(n==2)return "S."+(i==null?"pair":i==0?"fst":"snd")
  const ps=ids(n,"F"),xs=ids(n),t=["×",...ps]
  if(i==null)return tag("tuple"+n,fn(ps,t),abstraction(xs,"("+xs.join(", ")+")"),ps)
  return tag("field"+n+"_"+i,fn([t],ps[i]),"λ x. x."+i,ps)
}
export function recordTag(d:string,f?:string){
  const fs=records.get(d)!,ts=fs.map(x=>ty(x.ty))
  if(d==score)return tuple(6,f==null?undefined:fs.findIndex(x=>x.key==f))
  if(f!=null)return tag("get"+stem(d)+"_"+f,fn([d],ts[fs.findIndex(x=>x.key==f)]),"λ x. x."+f)
  if(d==unit)return tag("tuple0",unit,"tt")
  return tag("pack"+stem(d),fn(ts,d),abstraction(ids(fs.length),"record { "+fs.map((x,i)=>x.key+" = p"+i).join("; ")+" }"))
}
export function group(d:string){return family.includes(d)?family:[d]}
export function fields(c:Ctor,a:T="A",r:T="R"){
  const ts:T[]=[],pat:string[]=[],vs:string[]=[],raw:T[]=[]
  for(let i=0;i<c.fields.length;i++){
    const t=subst(ty(c.fields[i]),new Map([["A",a]]))
    const x="v"+i,h="h"+i
    ts.push(t);vs.push(x);raw.push(t)
    const src=ty(c.fields[i]),ih=src[0]=="→"?src[2]:src,d=head(ih)
    if(group(c.owner).includes(d)){
      const ir=d==c.owner?r:unit; ts.push(t[0]=="→"?fn([t[1]],ir):ir)
      vs.push(h);pat.push("("+x+" → "+h+")")
    }else pat.push(x)
  }
  return {ts,vs,pat,raw}
}
export function fold(d:string){
  if(smallFolds.has(d))return "S."+smallFolds.get(d)
  if(d==char)return tag("foldChar",fn([fn([nat],"R"),char],"R"),"λ f c. elim c [ char n ok ↦ f n ]",["R"])
  const ds=data.get(d)!, genericD=generic.has(d)
  const ts:T[]=[],cs:string[]=[]
  for(const [i,c] of ds.entries()){
    const {ts:args,vs,pat}=fields(c)
    for(const [i,x] of c.fields.entries())if(group(d).includes(head(x))&&head(x)!=d){pat[i]="v"+i;vs[vs.indexOf("h"+i)]="tt"}
    ts.push(fn(args,"R"))
    const p=d==str?(i==0?"[]ˢ":pat.join(" ∷ˢ ")):[name(c.key),...pat].join(" ")
    cs.push(p+" ↦ "+["p"+i,...vs].join(" "))
  }
  const t=fn([...ts,genericD?[d,"A"]:d],"R")
  return tag("fold"+stem(d),t,abstraction([...ids(ds.length),"x"],"elim x [\n    "+cs.join("\n  | ")+"\n  ]"),genericD?["A","R"]:["R"])
}

// The sole indexed record has six constant fields. Use their flat product.
// A list fold that consumes this product must still have the source's
// precise motive on a neutral list. Pack at the edge and unpack in each
// branch. The three indices are term arguments, never opcode payloads.
export const pack=(x:string)=>"(record { "+records.get(score)!.map((f,i)=>f.key+" = "+x+"."+i).join("; ")+" })"
export const unpack=(x:string)=>"("+records.get(score)!.map(f=>x+"."+f.key).join(", ")+")"
export function indexedFold(t:T,indices:T[],two:boolean){
  const l=two?"ys ":""
  const a=two?"(List "+name(j("State.Val"))+") → ":""
  const row=name(score)+" d b m"
  const end=a+row+" → "+name(j("Rows.Verdict"))
  const u=two?"us ":""
  const rhs="λ d b m z f xs "+l+"s. (elim xs as (λ _. "+end+") [\n"+
    "    [] ↦ λ "+l+"r. z "+l+unpack("r")+"\n"+
    "  | v ∷ (vs → h) ↦ λ "+l+"r. f v vs (λ "+u+"q. h "+u+pack("q")+") "+l+unpack("r")+"\n"+
    "  ]) "+l+pack("s")
  return tag(two?"foldIndexedWith":"foldIndexed",fn(indices,t),rhs)
}

// In a chain of alternative answers, the rest and the induction
// hypothesis on it are both suspended. Neither changes its meaning.
export const deferred = (k:string)=>k==j("Choice.way")
export function stored(k:string,ts:T[]):T[]{
  return deferred(k)?ts.map((t,i)=>i===0?t:["delayT",t]):ts
}
