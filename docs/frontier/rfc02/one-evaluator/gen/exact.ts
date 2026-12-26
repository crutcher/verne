// Observations are first order. Show that no two trees can represent the
// same observation, including all the bytes of a write request.
import {T,head,nat,list,option,j,data} from "./core"
import {name} from "./types"
import {fields,stem,ids} from "./alphabet"
import {tc} from "./laws"

const proof=(d:string)=>"unique"+stem(d)
function same(t:T):string {
  if (t==nat)return "(λ a. fixed)"
  if(head(t)==list||head(t)==option)return "("+(head(t)==list?"exactList":"exactOption")+" "+tc(t[1])+" "+same(t[1])+")"
  return proof(head(t))
}
export function exact(){
  const lines=[`
abbrev Unique : Ty → Type 0
Unique A = (a : El A) (x : V) → Rep A a x → (y : V) → Rep A a y → x ≡ y

abbrev Same : (V → Type 0) → Type 0
Same P = (x : V) → P x → (y : V) → P y → x ≡ y

pub fixed : {x : V} → Same (Is x)
fixed a p b q = p ∙ sym q

pub bothSame : {P Q : V → Type 0} → Same P → Same Q → Same (Times P Q)
bothSame f g x p y q = p.2 ∙ (λ i. pair (f p.0 p.3 q.0 q.3 i) (g p.1 p.4 q.1 q.4 i)) ∙ sym q.2

pub exactList : (A : Ty) → Unique A → Unique (listT A)
exactList A f [] = bothSame fixed fixed
exactList A f (x ∷ xs) = bothSame fixed (bothSame (f x) (exactList A f xs))

pub exactOption : (A : Ty) → Unique A → Unique (optionT A)
exactOption A f none = bothSame fixed fixed
exactOption A f (some a) = bothSame fixed (f a)
`]
  for(const d of ["State.Datum","State.Request","State.Stop","Meaning.End","Meaning.Sight"].map(j)){
    lines.push("pub "+proof(d)+" : Unique "+tc(d))
    for(const c of data.get(d)!){
      const ts=fields(c).raw,vs=ids(ts.length)
      const pattern=vs.length?"("+[name(c.key),...vs].join(" ")+")":name(c.key)
      const proofField=(t:T,i:number)=>t==nat?"fixed":"("+same(t)+" "+vs[i]+")"
      const p=ts.map(proofField).reduceRight((a,b)=>"(bothSame "+b+" "+a+")","fixed")
      lines.push(proof(d)+" "+pattern+" = bothSame fixed "+p)
    }
    lines.push("")
  }
  return lines.join("\n")
}
