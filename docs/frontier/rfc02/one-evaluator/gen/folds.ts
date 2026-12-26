import {T,fn,tail,head,one,j,generic,data,family,ctors} from "./core"
import {fields,ids,stem,tab,stored,deferred} from "./alphabet"
import {name,ty} from "./types"
import {Arg,E,term,tc,save,prefix,apply,field,tagNumber,parameters,context,apps,turn,canonical,last,literal} from "./laws"

// Elimination over a single node. Recursive slots across the mutual family
// receive unit here. Pattern matrices use the separate history operator.
export function fold(d:string){
  const key="fold"+stem(d), spec=tab.get(key)!
  const cs=data.get(d)!,n=cs.length+1,xs=ids(n),ts=cs.map(c=>fn(fields(c).ts,"R"))
  ts.push(generic.has(d)?[d,"A"]:d)
  const t=fn(ts,"R"), raw={...last(0,"q"+(n-1)),t:d,value:"z"}
  const arms:string[]=[],goals:string[]=[]
  const selector=turn(raw,"L",canonical(d))
  const id=key+"Arms",goal=key+"Proof",body="(test "+selector.c+" (cases "+id+"))"
  const params=spec.params,param=params.join(" ")
  const semantic=key+"Meaning"
  const mean=semantic+" "+param
  for(const [i,c] of cs.entries()){
    const f=fields(c)
    let a:Arg={...last(n-1-i,"q"+i),t:ts[i],value:"p"+i}
    const ns=ids(f.raw.length,"v")
    const pat=ns.length?"("+name(c.key)+" "+ns.join(" ")+")":name(c.key)
    for (const [j,v] of ns.entries()) {
      const t=f.raw[j]
      a=apply(a,field(raw,d,j,t,v))
      if(family.includes(d)&&family.includes(head(t))){
        if(head(t)==d)throw Error("recursive child "+key)
        a=apply(a,{t:"unitT",value:"tt",...literal(0)})
      }
    }
    const tag=tagNumber(c.key)
    arms[tag]=a.c
    goals.push(goal+" "+param+" "+apps([...xs.slice(0,-1),pat])+" = (testE "+selector.p+" (armE "+id+" "+tag+" tt "+a.p+"))")
  }
  const prep="abbrev "+semantic+" : ("+param+" : Ty) → El "+tc(t)+"\n"+mean+" = "+spec.rhs+"\n"+
    "abbrev "+id+" : List Code\n"+id+" = [ "+Array.from({length:arms.length},(_,i)=>arms[i]??"C.ident").join(", ")+" ]\n"+
    "pub "+goal+" : ("+param+" : Ty) → "+parameters(xs,ts)+"Eval "+body+" "+context(n)+" (Rep R ("+mean+" "+xs.join(" ")+"))\n"+goals.join("\n")
  return prep+"\n"+term(key,t,n,mean,{c:body,p:"("+goal+" "+param+" "+apps(xs)+")"},params)
}

// In a recursive sum, the extra branch argument immediately follows its
// recursive field. An induction on the source value justifies calling self.
export function recursiveFold(d:string){
  const key="fold"+stem(d),spec=tab.get(key)!
  const cs=data.get(d)!,n=cs.length+1,xs=ids(n),ts=[...cs.map(c=>fn(stored(c.key,fields(c).ts),"R")),d]
  const t=fn(ts,"R")
  function lifted(a:E):E{return {c:"(C.seq C.right "+a.c+")",p:"(second "+a.p+")"}}
  const raw={...lifted(last(0,"q"+(n-1))),t:d,value:"z"}
  const arms:string[]=[],proofs:string[]=[]
  const selector=turn(raw,"L",canonical(d))
  const id=key+"Arms",goal=key+"Proof",body="(C.fix (test "+selector.c+" (cases "+id+")))"
  const sem=key+"Meaning", mean=sem+" R"
  const partial=mean+" "+xs.slice(0,-1).join(" ")
  for(const [i,c] of cs.entries()){
    const f=fields(c)
    let a:Arg={...lifted(last(n-1-i,"q"+i)),t:ts[i],value:"p"+i}
    const ns=ids(f.raw.length,"v")
    const pat=ns.length?"("+name(c.key)+" "+ns.join(" ")+")":name(c.key)
    for (const [j,v] of ns.entries()){
      const t=f.raw[j],arg=field(raw,d,j,t,v)
      a=apply(a,arg)
      if(head(t)==d){
        const call=goal+" R "+[...xs.slice(0,-1),v,"e",...ids(n-1,"w"),"child",...ids(n-1,"q"),"ok"].join(" ")
        const delayed=deferred(c.key)
        const value=delayed?"(now "+arg.c+")":arg.c
        const law=delayed?"(nowE "+arg.p+")":arg.p
        const code="(invoke C.left "+value+")"
        const proof="(nextE "+law+" (λ child ok. "+call+"))"
        a=apply(a,{t:delayed?["delayT","R"]:"R",value:"("+partial+" "+v+")",
          c:delayed?"(later "+code+")":code,p:delayed?"(laterE "+proof+")":proof})
      }else if(family.includes(head(t)))a=apply(a,{t:"unitT",value:"tt",...literal(0)})
    }
    const tag=tagNumber(c.key)
    arms[tag]=a.c
    proofs.push(goal+" R "+apps([...xs.slice(0,-1),pat])+" = fixE (testE "+selector.p+" (armE "+id+" "+tag+" tt "+a.p+"))")
  }
  return ["abbrev "+sem+" : (R : Ty) → El "+tc(t),mean+" = "+spec.rhs,
    "abbrev "+id+" : List Code",id+" = [ "+Array.from({length:arms.length},(_,i)=>arms[i]??"C.ident").join(", ")+" ]",
    "pub "+goal+" : (R : Ty) → "+parameters(xs,ts)+"Eval "+body+" "+context(n)+" (Rep R ("+mean+" "+xs.join(" ")+"))",
    ...proofs,term(key,t,n,mean,{c:body,p:"("+goal+" R "+apps(xs)+")"},["R"])].join("\n")
}
