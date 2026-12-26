// Small proof terms for selectors, applications, branches and curried tags.
import {readFileSync,writeFileSync} from "node:fs"
import {T,arr,head,tail,nat,list,option,unit,family,data,ctors,j,fn} from "./core"
import {after,domain,domains,ref,ty,mods,header,imports,name} from "./types"
import {ids,stem,tab} from "./alphabet"
import {typeCode} from "./emit"
import {matrices} from "./history"
import {clean} from "./modules"
export const snapshot=JSON.parse(readFileSync("work/generated.json","utf8"))
for(const [k,v] of snapshot.mods)mods.set(k,v)
for(const [k,v] of snapshot.matrices)matrices.set(k,v)
for(const [k,v] of snapshot.tab)tab.set(k,v)
export const save=(m:string,s:string)=>writeFileSync("src/"+m+".antt",clean(s))
export const tc=(t:T)=>typeCode(t).replaceAll("X.","")
export const surround=(n:number,m:string,s:string)=>("("+m+" ").repeat(n)+s+")".repeat(n)
export type E={c:string,p:string}
export type Arg=E&{value:string,t:T}
export const literal=(i:number):E=>({c:"(C.lit "+i+")",p:"(litE refl)"})
export const last=(depth:number,p:string):E=>({c:"(C.access "+depth+")",p:surround(depth,"behind","(pick "+p+")")})
export function project(a:E,side:"L"|"R",canonical=false):E {
  return {c:"(C.seq "+a.c+(side=="L"?" C.left)":" C.right)"),p:"("+(canonical?"down":"at")+side+" "+a.p+")"}
}
export function turn(a:E,path:string,canonical=false){
  for(const side of path)a=project(a,side as "L"|"R",canonical)
  return a
}
export function pair(a:E,b:E,canonical=false):E {
  return {c:"(C.fork "+a.c+" "+b.c+")",p:"("+(canonical?"exactPair":"make")+" "+a.p+" "+b.p+")"}
}
export const spine=(xs:E[],canonical=false)=>xs.reduceRight((tail,x)=>pair(x,tail,canonical),literal(0))
export function apply(f:Arg,x:Arg):Arg {
  return {c:"(C.applied "+f.c+" "+x.c+")",p:"(fastApp {A = "+tc(domain(f.t))+"} {B = "+tc(after(f.t))+"} {f = "+f.value+"} {a = "+x.value+"} "+f.p+" "+x.p+")",value:"("+f.value+" "+x.value+")",t:after(f.t)}
}
export const wrap=(xs:string[],proof:string)=>xs.reduceRight((a,x,i)=>"(lamE (λ "+x+" w"+i+" q"+i+". callE "+a+"))",proof)
export const term=(k:string,t:T,n:number,rhs:string,e:E,ps:string[]=[],vs=ids(n),helper="")=>
  "abbrev pub "+k+" : {G"+ps.map(p=>" "+p).join("")+" : Ty} → Term G "+tc(t)+"\n"+
  k+" {G}"+ps.map(p=>" {"+p+"}").join("")+" = record {\n  code = "+surround(n,"C.lam",e.c)+
  ";\n  mean = λ g. "+rhs+";\n  ok = λ g e h. "+wrap(vs,e.p)+";\n}\n"+helper
export const context=(n:number)=>ids(n,"w").reduce((x,w)=>"(pair "+x+" "+w+")","e")
export const parameters=(xs:string[],ts:T[])=>xs.map((x,i)=>"("+x+" : El "+tc(ts[i])+")").join(" ")+
  " (e "+ids(xs.length,"w").join(" ")+" : V) → "+xs.map((x,i)=>"Rep "+tc(ts[i])+" "+x+" w"+i+" → ").join("")
export const apps=(xs:string[])=>[...xs,"e",...ids(xs.length,"w"),...ids(xs.length,"q")].join(" ")
export function tagNumber(key:string){
  const d=ctors.get(key)!.owner
  return (family.includes(d)?family:[d]).flatMap(t=>data.get(t)!).findIndex(c=>c.key==key)
}
export const canonical=(d:string)=>family.includes(d)||d==j("Names.Foreign")
export function field(raw:E,d:string,i:number,t:T,value:string):Arg {
  const exact=canonical(d)
  let a=turn(raw,d==list?"R"+(i?"R":"L"):d==option||d==j("Names.Foreign")?"R":"R".repeat(i+1)+"L",exact)
  if(exact&&(head(t)==ref||head(t)==list))
    a.p="("+(head(t)==ref?"asRef":"asText")+" "+value+" "+a.p+")"
  return {...a,t,value}
}
export const prefix=()=>[header,"from Prim.Native.Nat use suc, zero","from std.List use [], ◌∷◌","from std.Option use none, some",
 "from std.Path use refl, subst, sym, ◌≡◌",
 "from terms.Term use Ty, Term, dataT, delayT, El, Rep, prod, arr, base, Times, natT, unitT",
 "from terms.Small use listT, optionT, boolT, refT, orderT, sideT",
 "from terms.Sound use Eval, leftE, rightE, litE, lamE, callE, identE, zeroE, sucE, combine, fixE",
 "from machine.Core use num, pair, V, Code","use machine.Core as C",
 "from terms.Local use pick, behind, fastApp",
 "from terms.Rules use Is, Later, later, laterE, now, nowE, make, exactPair, first, second, atL, atR, downL, downR, test, testE, armE, cases, invoke, appE, change, tag, after",
 "from terms.Enc use asRef, asText, toRef, toText, literal","from terms.WriteRef use text",
 "from terms.Spines use ChildrenList, ChildrenNat, historyList, historyNat",
 "from terms.Table use "+["tNames_Foreign",...family.flatMap(d=>["Children"+tail(d),"history"+tail(d),"t"+stem(d)])].join(", "),
 imports()].join("\n")+"\n"
