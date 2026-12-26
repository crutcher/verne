// A flat product is stored as a right spine with a zero sentinel.
import {fn} from "./core"
import {ids,abstraction} from "./alphabet"
import {last,turn,spine,term,prefix,save,literal} from "./laws"
const out=[term("tuple0",'"Prim.Unit"',0,"tt",literal(0))]
for(const n of [3,4,5,6]){
  const ps=ids(n,"F"),xs=ids(n),t=["×",...ps]
  const rel=ps.reduceRight((q,p,i)=>"(Times (Rep "+p+" t."+i+") "+q+")","(Is (num 0))")
  out.push("abbrev pub prod"+n+" : "+"Ty → ".repeat(n)+"Ty\nprod"+n+" "+ps.join(" ")+" = dataT ("+ps.map(x=>"El "+x).join(" × ")+") (λ t. "+rel+")")
  out.push(term("tuple"+n,fn(ps,t),n,abstraction(xs,"("+xs.join(", ")+")"),spine(xs.map((x,i)=>last(n-i-1,"q"+i))),ps))
  for(const [i,p] of ps.entries())
    out.push(term("field"+n+"_"+i,fn([t],p),1,"λ x. x."+i,turn(last(0,"q0"),"R".repeat(i)+"L"),ps))
}
save("Tuple",prefix()+out.join("\n"))
