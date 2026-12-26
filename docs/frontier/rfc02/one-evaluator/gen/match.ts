// Record the runtime projection of each bound variable. Each path in a
// pattern tree gives one clause of the proof, checked against the original
// dependent eliminator. No match or callback goes into a machine opcode.
import {matrices,Expr} from "./history"
import {T,arr,j,tail,head,nat,list,option,unit,family,data,ctors,fn,show} from "./core"
import {ids,fields,tab} from "./alphabet"
import {name,after,domains} from "./types"
import {E,Arg,save,tc,apply,last,turn,field,context,parameters,apps,term,canonical,tagNumber,prefix} from "./laws"
type Path={names:Map<string,Arg>,patterns:Map<string,string>,extra:number,steps:((q:string)=>string)[]}
const pattern=(k:string,d:string,xs:string[])=>d==list?(xs.length?"("+xs.join(" ∷ ")+")":"[]"):
  xs.length?"("+[d==nat?"suc":name(k),...xs].join(" ")+")":d==nat?"zero":name(k)
const extended=(node:Expr):number=>"id" in node ? 0 : Math.max(...node.arms.map(a=>a.locals.length-node.args.length+extended(a.tree)))
export function matrix(k:string){
  const {full,expr,inputs,key}=matrices.get(k)!
  const extra=extended(expr)
  const names=[...inputs,...ids(extra,"b")]
  const n=names.length, ts=domains(full,n), r=after(full,n)
  const defs:string[]=[], clauses:string[]=[]
  const path:Path={names:new Map(),patterns:new Map(),extra:0,steps:[]}
  for(const [i,x] of names.entries()){
    const t=ts[i],a=last(n-i-1,"q"+i)
    if(x=="z"){
      const d=head(t).slice(7)
      path.names.set("z.0",{...turn(a,"L"),value:"root",t:d=="List"?[list,t[1]]:d=="Nat"?nat:j("State."+d)})
      path.names.set("z.1",{...turn(a,"R"),value:"kids",t:unit})
      path.patterns.set("z","(root, kids)")
    }else path.names.set(x,{...a,t,value:x})
  }
  const single=head(ts[names.indexOf("z")])=="HistoryList"||head(ts[names.indexOf("z")])=="HistoryNat"
  const expand=(s:Path,x:string):string=>x.replace(/\b(?:root|u\d+|v\d+|a\d+|b\d+|z)\b/g,y=>s.patterns.has(y)?expand(s,s.patterns.get(y)!):y)
  function get(s:Path,x:string):Arg {
    if(s.names.has(x))return s.names.get(x)!
    const [v,...steps]=x.split(".")
    const a=s.names.get(v)
    if(!a)throw Error(k+" unknown "+x)
    let q:E=a
    for(const step of steps){
      const i=Number(step)
      if(single)q={c:"(now "+q.c+")",p:"(nowE "+q.p+")"}
      q=turn(q,single?(i===0?"L":"R"):"R".repeat(Math.floor(i/2))+"L"+(i%2?"R":"L"))
    }
    return {...q,value:[a.value,...steps].join("."),t:unit}
  }
  function walk(s:Path,x:Expr):string {
    if("id" in x){
      let f=get(s,"p"+x.id)
      for(const v of [...x.env,...ids(extra,"b").slice(s.extra)]) {
        const arg=get(s,v)
        f=apply(f,{...arg,value:expand(s,arg.value)})
      }
      const ps=names.map(v=>expand(s,v))
      clauses.push("prove"+k+" "+apps(ps)+" = "+s.steps.reduceRight((p,step)=>step(p),f.p))
      return f.c
    }
    const raw=get(s,x.scr),d=x.d
    const selector=d===nat?raw:turn(raw,"L",canonical(d))
    const arms:string[]=[]
    const id="arms"+k+"_"+defs.length
    const index=defs.push("")-1
    for(const a of x.arms){
      const branch:Path={names:new Map(s.names),patterns:new Map(s.patterns),steps:s.steps.slice(),extra:s.extra}
      branch.patterns.set(raw.value,pattern(a.c,d,a.fields))
      const f=fields(ctors.get(a.c)!,d===list||d===option?raw.t[1]:"A")
      a.fields.forEach((v,i)=>branch.names.set(v,field(raw,d,i,f.raw[i],v)))
      for(const [i,v] of a.locals.entries())branch.names.set(v,get(s,x.args[i]??("b"+branch.extra++)))
      const tag=tagNumber(a.c)
      if(d==nat){
        branch.steps.push(p=>"(testE "+selector.p+" "+(tag==0?"(zeroE "+p+")":"(sucE (second "+p+"))")+")")
      }else branch.steps.push(p=>"(testE "+selector.p+" (armE "+id+" "+tag+" tt "+p+"))")
      arms[tag]=walk(branch,a.tree)
    }
    if(d===nat){
      defs[index]=""
      return "(test "+selector.c+" (C.split "+arms[0]+" (C.seq C.right "+arms[1]+")))"
    }
    defs[index]="abbrev "+id+" : List Code\n"+id+" = [ "+Array.from({length:arms.length},(_,i)=>arms[i]??"C.ident").join(", ")+" ]"
    return "(test "+selector.c+" (cases "+id+"))"
  }
  const code=walk(path,expr)
  const semantic="mean"+k
  const goal="pub prove"+k+" : "+parameters(names,ts)+"Eval "+code+" "+context(n)+" (Rep "+tc(r)+" ("+semantic+" "+names.join(" ")+"))"
  return ["abbrev "+semantic+" : El "+tc(full),semantic+" = "+key,...defs.reverse(),goal,...clauses,
    term(k,full,n,semantic,{c:code,p:"(prove"+k+" "+apps(names)+")"},[],names)].join("\n")
}
