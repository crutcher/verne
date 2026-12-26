import {exact} from "./exact"
// Build the two parts together. A projection supplies the starting tree and
// the other projection discharges the input premise of the prefix theorem.
import {T,arr,tail,nat,bool,list,option,j,family,data,records} from "./core"
import {ty,name,ref} from "./types"
import {ids,fields,stem} from "./alphabet"
import {tc,tagNumber,prefix,save} from "./laws"
import {imports,ordinary,foreign,extraTypes} from "./data"

const enc=(d:string)=>"put"+stem(d)
function put(t:T):string {
  if (t==nat) return "putNat"
  if (t==bool) return "putBool"
  if (t==ref) return "putRef"
  if (family.includes(t as string)||t==foreign||ordinary.includes(t as string))return enc(t as string)
  const [k,...xs]=arr(t)
  const f=k==list?"putList":k==option?"putOption":k=="×"&&xs.length==2?"putBoth":""
  if (!f)throw Error("Unknown input type "+JSON.stringify(t))
  return "("+[f,...xs.map(tc),...xs.map(put)].join(" ")+")"
}
function body(ts:T[],vs:string[],tag?:number){
  const names=ids(ts.length,"u")
  const bindings=ts.map((t,i)=>"let "+names[i]+" = "+put(t)+" "+vs[i]+" in ").join("")
  const parts=names.map(x=>[x+".0",x+".1"])
  if(tag!==undefined)parts.unshift(["(num "+tag+")","refl"])
  const [v,p]=parts.reduceRight(([v,p],[x,q])=>["(pair "+x+" "+v+")","("+[x,v,"refl",q,p].join(", ")+")"],["(num 0)","refl"])
  return bindings+"("+v+", "+p+")"
}

export function encode(){
  const lines=[prefix(),extraTypes,imports("Data",ordinary.map(d=>"t"+stem(d))),
    "from std.Path use ◌∙◌","from terms.Table use foreign, "+family.map(d=>"enc"+tail(d)).join(", "),`
from terms.Enc use reference, ofRef

abbrev Box : (A : Ty) → El A → Type 0
Box A x = (w : V) × Rep A x w

abbrev pub Put : Ty → Type 0
Put A = (x : El A) → Box A x

abbrev pub putNat : Put natT
putNat x = (num x, refl)

abbrev putBool : Put boolT
putBool x = (elim x [ false ↦ num 0 | true ↦ num 1 ], refl)

abbrev putRef : Put refT
putRef x = (reference x, ofRef x)

abbrev pub putList : (A : Ty) → Put A → Put (listT A)
putList A f [] = (pair (num 0) (num 0), (num 0, num 0, refl, refl, refl))
putList A f (x ∷ xs) =
  let a = f x in let b = putList A f xs in
  (pair (num 1) (pair a.0 b.0), (num 1, pair a.0 b.0, refl, refl, (a.0, b.0, refl, a.1, b.1)))

abbrev pub putOption : (A : Ty) → Put A → Put (optionT A)
putOption A f none = (pair (num 0) (num 0), (num 0, num 0, refl, refl, refl))
putOption A f (some x) = let a = f x in (pair (num 1) a.0, (num 1, a.0, refl, refl, a.1))

abbrev putBoth : (A B : Ty) → Put A → Put B → Put (prod A B)
putBoth A B f g x = let a = f x.0 in let b = g x.1 in (pair a.0 b.0, (a.0, b.0, refl, a.1, b.1))
`]
  for(const d of [foreign,...family,...ordinary]){
    if(![...family,foreign,j("Names.Builtin"),j("Meaning.Sight"),j("Meaning.End")].includes(d)&&!stem(d).startsWith("State_"))continue
    const k=enc(d)
    lines.push("abbrev pub "+k+" : Put "+tc(d))
    const row=records.get(d)
    if(d==foreign||family.includes(d))lines.push(k+" x = ("+(d==foreign?"foreign":"enc"+tail(d))+" x, refl)")
    else if(row)lines.push(k+" x = "+body(row.map(f=>ty(f.ty)),row.map(f=>"x."+f.key)))
    else for(const c of data.get(d)!){
      const ts=fields(c).raw,vs=ids(ts.length)
      const value=vs.length?"("+name(c.key)+" "+vs.join(" ")+")":name(c.key)
      lines.push(k+" "+value+" = "+body(ts,vs,tagNumber(c.key)))
    }
    lines.push("")
  }
  for(const d of [j("State.State"),j("State.Input"),j("Meaning.Sight")]){
    const t=tail(d)
    lines.push("abbrev pub encode"+t+" : "+name(d)+" → V",
      "encode"+t+" x = ("+enc(d)+" x).0",
      "pub valid"+t+" : (x : "+name(d)+") → Rep "+tc(d)+" x (encode"+t+" x)",
      "valid"+t+" x = ("+enc(d)+" x).1","")
  }
  lines.push(exact())
  save("Encode",lines.join("\n"))
}
