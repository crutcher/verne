// Turn the shape of a value into the predicate "all its references are allowed".
// The heap is deliberately excluded. We relate it by deletion in Relation.antt.
import {T,j,tail,arr,head,data,records,family,generic,list,option} from "./core"
import {name,type,ty,header,imports,ref,score} from "./types"
import {ids,stem} from "./alphabet"
import {clean} from "./modules"

export const all = [...data.keys(),...records.keys()].filter(d=>d.startsWith('"julia.') &&
  ![ref,score,j("State.State"),j("Verbs.Holder")].includes(d) && !d.startsWith('"julia.Names.'))
export const pName=(d:string)=>"P"+stem(d).replace(/^State_/,"")
export const par=(s:string)=>s.includes(" ")?'('+s+')':s
export const groupOf=(xs:string[])=>xs.length<2?xs[0]??"tt":"("+xs.join(", ")+")"
export const pr=(n:number,i:number)=>n<2?"":"."+i
export const prod=(xs:string[])=>xs.length<2?xs[0]??"(Unit {0})":xs.join(" × ")
export const pat=(k:string,args:string[])=>{
  if(tail(k)=="◌∷◌")return "("+args.join(" ∷ ")+")"
  return par([name(k),...args].join(" "))
}
export const trivial=(d:string)=>!all.includes(d)||data.get(d)?.every(c=>c.fields.length==0)||
  [j("Rows.Verdict"),j("State.Stop")].includes(d)
export function pred(t:T,raw=false):string{
  const [d,...xs]=arr(t) as [string,...T[]]
  const ps=(ts:T[])=>ts.map(x=>" "+pred(x,raw)).join("")
  if(d=="→")return "(Arr"+ps(xs)+")"
  if(d=="×"&&xs[0]==ref&&xs[1]==j("State.Val"))raw=true
  if(d=="×")return "(Both"+xs.length+ps(xs)+")"
  if(d==ref)return raw?"(Any "+type(t)+")":"L"
  if(d==list)return "(All"+ps(xs)+")"
  if(d==option)return "(Maybe"+ps(xs)+")"
  if(d.startsWith("History"))return "(P"+d+" L"+ps(xs)+")"
  if(!d.startsWith('"'))return "P"+d
  if(trivial(d))return "(Any "+type(t)+")"
  return "("+pName(d)+" L"+ps(xs)+")"
}
export const common=()=>[header,"from std.List use [], ◌∷◌","from std.Option use none, some",imports()].join("\n")
export function support(){
  const out=[`-- The argument L says which names may be used. A function must carry
-- admissible arguments to admissible results, including in continuations.
abbrev pub Any : (A : Type 0) → A → Type 0
Any A x = Unit {0}

abbrev pub Arr : {A B : Type 0} → (A → Type 0) → (B → Type 0) → (A → B) → Type 0
Arr {A} P Q f = (x : A) → P x → Q (f x)

abbrev pub All : {A : Type 0} → (A → Type 0) → List A → Type 0
All P [] = Unit {0}
All P (x ∷ xs) = P x × All P xs

abbrev pub Maybe : {A : Type 0} → (A → Type 0) → Option A → Type 0
Maybe P none = Unit {0}
Maybe P (some x) = P x
`]
  for(let n=2;n<=8;n++){
    const vs=ids(n,"A"),ps=ids(n,"P")
    out.push("abbrev pub Both"+n+" : {"+vs.join(" ")+" : Type 0} → "+vs.map(v=>"("+v+" → Type 0) → ").join("")+"("+vs.join(" × ")+") → Type 0",
      "Both"+n+" "+ps.join(" ")+" p = "+ps.map((p,i)=>p+" p."+i).join(" × "),"")
  }
  const done=new Set<string>()
  function visit(d:string){
    if(done.has(d)||trivial(d))return
    const ds=family.includes(d)?family:[d],pre=ds.length>1?"  ":""
    ds.forEach(x=>done.add(x))
    const dep=(t:T)=>{if(typeof t=="string")visit(t);else t.forEach(dep)}
    const chunk:string[]=[]
    if(pre)chunk.push("abbrev mutual")
    for(const k of ds){
      const p=pName(k),a=generic.has(k)
      const here=p+" L"+(a?" PA":"")
      const sig=(pre?"":"abbrev ")+"pub "+p+" : "+(a?"{A : Type 0} → ":"")+"("+name(ref)+" → Type 0) → "+(a?"(A → Type 0) → ":"")+type(a?[k,"A"]:k)+" → Type 0"
      chunk.push(pre+sig)
      const fields=(ts:T[],xs:string[],key="")=>prod(ts.map((t,i)=>{
        dep(t)
        if(t[0]=="→"&&head(t[2])==k){
          return "((x : "+type(t[1])+") → "+pred(t[1])+" x → "+here+" ("+xs[i]+" x))"
        }
        return pred(t,k==j("State.Var")||key==j("Verbs.identity"))+" "+xs[i]
      }))
      if(records.has(k)){
        const fs=records.get(k)!
        chunk.push(pre+here+" s =\n"+pre+"  "+fields(fs.map(f=>ty(f.ty)),fs.map(f=>"s."+f.key)).replaceAll(" × "," ×\n"+pre+"  "))
      }else for(const c of data.get(k)!){
        const xs=ids(c.fields.length)
        chunk.push(pre+here+" "+pat(c.key,xs)+" = "+fields(c.fields.map(ty),xs,c.key))
      }
      chunk.push("")
    }
    out.push(...chunk)
  }
  all.forEach(visit)
  return clean(common()+"\n\n"+out.join("\n"))
}
export const usesSupport=()=>"from safe.Support use "+["Any","All","Maybe","Arr",...Array.from({length:7},(_,i)=>"Both"+(i+2)),...all.filter(d=>!trivial(d)).map(pName)].join(", ")
