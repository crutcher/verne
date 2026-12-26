// Read the clause matrix as patterns. At each leaf we have exactly
// the proofs for the fields bound there and for the selected recursive calls.
import {matrices,helper,helperType} from "./history"
import {patterns} from "./laws"
import {j,nat,un,sig,raw} from "./core"
import {tab,ids} from "./alphabet"
import {pr,common,usesSupport} from "./support"
import {easy,goal,lbind,bind} from "./logical"
import {clean} from "./modules"
// References in substitution keys and binder operations have no heap rights.
// An incorrect classification cannot discharge a load or rebuild a Val.ref.
export function rawIn(k:string){
  if(k.startsWith('"julia.Maps.')||k==j("Step.values_of")||k==j("Define.members_as"))return true
  // The variables that a walk through a type has met. It loads no object.
  if(k.startsWith('"julia.FreeVars.'))return true
  // A serial table key carries no right to inspect an object.
  if(k==j("Hash.bound")||k==j("Hash.mutable_id"))return true
  if(k.startsWith('"julia.Hash.key_ty.')&&helper(k))return helperType(k).d==j("State.Ty")
  if(!/^"julia\.(Types|Choice|Layout|Specific|Written)\./.test(k))return false
  if(helper(k)&&helperType(k).d==j("State.Var"))return true
  return !!(sig.get(k)?.includes(j("State.Ref"))||raw.get(k)?.includes(j("Types.var_ref")))
}
export const tables=["Nat","List","Ty","Var","Val","Place","Vals"].map(x=>"History"+x)
export const tableUses=["from safe.Ops use "+tables.join(", "),"from safe.Tables use "+tables.map(k=>"P"+k).join(", ")]
export function matricesProof(){
  const out:string[]=[]
  for(const [name,{k,rows,outer,rest}] of matrices){
    const shape=tab.get(name)!.shape,raw=rawIn(k)
    if(easy(shape,raw))continue
    out.push("-- "+un(k),"pub p"+name+" : "+lbind+" → "+goal(shape,"v"+name,raw))
    const count=(r:typeof rows[number])=>r.splits.reduce((n,s)=>n+Math.max(0,s.locals.length+1-s.actual.length),0)
    const extra=ids(Math.max(...rows.map(count)),"b")
    for(const [n,row] of rows.entries()){
      const values=new Map<string,string>([["z.0","root"],["z.1","chart"]])
      const facts=new Map<string,string>([["z.0","hz.0"],["z.1","hz.1"]])
      const expand=(s:string):string=>values.has(s)?expand(values.get(s)!):s.replace(/\bv\d+\b/g,x=>values.has(x)?expand(x):x)
      let at=0
      function rename(x:string){
        const m=x.match(/^(z\.[01]|[uvab]\d+)(.*)$/)
        if(!m)throw Error(name+" name "+x)
        return [expand(m[1])+m[2],(facts.get(m[1])??"h"+m[1])+m[2]]
      }
      for(const {d,key,fields,locals,actual} of row.splits){
        const [x,h]=rename(actual[0])
        values.set(x,patterns(d,key,fields))
        for(const [i,a] of fields.entries())facts.set(a,d==nat||raw&&["ref","item","inside"].some(s=>key==j("State."+s))&&i==(key==j("State.inside")?0:1)?"tt":h+pr(fields.length,i))
        for(const [i,a] of locals.entries()){
          const [e,p]=rename(actual[i+1]??extra[at++])
          values.set(a,e);facts.set(a,p)
        }
      }
      const pairs=(vs:string[])=>vs.flatMap(x=>[expand(x),"h"+x])
      const args=[...row.args.flatMap(rename),...bind(extra.slice(at))]
      const params=[...bind(ids(rows.length)),...pairs(outer),"("+expand("root")+", chart)","hz",...pairs(rest),...pairs(extra)]
      out.push(["p"+name,"L",...params,"=","hp"+n,...args].join(" "))
    }
    out.push("")
  }
  return clean([common(),usesSupport(),...tableUses,"from safe.Ops use "+[...matrices.keys()].map(x=>"v"+x).join(", "),
    "from Prim.Native.Nat use suc, zero","",...out].join("\n"))
}
