import {pack,unpack} from "./alphabet"
import {j,un,tail} from "./core"
import {signature,name} from "./types"
import type {Node} from "./quote"
import {ids,abstraction} from "./alphabet"
export const key=(k:string)=>"q"+un(k).replace(/^julia\./,"").replaceAll(".","_").replaceAll("@","").replaceAll("◌>>=◌","bind").replaceAll("◌>>◌","seq").replaceAll("◌&&◌","and").replaceAll("◌||◌","or").replaceAll("◌++◌","append")
export function size(x:Node):number{
  return (x.label[0]=="#"?Number(x.label.slice(1))+1:1)+x.kids.reduce((s,z)=>s+size(z),0)
}
const wrap=(s:string)=>s.includes(" ")?"("+s+")":s
export function equation(k:string){
  const s=signature(k)
  const last=Math.max(-1,...s.params.keys())
  const vs=ids(last+1-s.params.size)
  let rhs=name(k)
  if(k.includes("◌"))rhs="λ f g. f "+tail(k).replaceAll("◌","")+" g"
  let a=0
  for(let i=0;i<=last;i++){
    const v=s.params.get(i)
    if(!k.includes("◌"))rhs+=v?" {"+v+" = "+v+"}":" "+vs[a++]
  }
  if(k==j("Specific.START"))rhs="λ d b m. "+unpack("("+rhs+" d b m)")
  if(k==j("Specific.judged"))rhs="λ d b m s. "+rhs+" d b m "+pack("s")
  if(k==j("Specific.scored"))rhs="λ d b m e xs ys s. "+rhs+" d b m e xs ys "+pack("s")
  const e="eq"+key(k).slice(1)
  const names=s.tvars.map(n=>" "+n).join("")
  return "pub "+e+" : "+(names?"("+names.trim()+" : Type 0) → ":"")+"mean "+wrap(key(k)+names)+" tt ≡ "+abstraction(vs,rhs)+"\n"+e+names+" = refl\n"
}
export const eqKey=(k:string)=>"eq"+key(k).slice(1)
export const named=(k:string)=>!k.includes("@")&&!(k.startsWith("\"text.")&&k.includes("_bytes"))
