import {share} from "./share"
// Compile a typed expression and its logical relation proof in parallel.
// Public links point straight back to the definition, so the generator is
// never trusted to assign a meaning to a row or to the judge.
import {T,j,un,tail,data} from "./core"
import {type,name,signature,ref,after,domain} from "./types"
import {ids,tab,pack,unpack,abstraction} from "./alphabet"
import {Node,lifted} from "./quote"
import {helper} from "./history"
import {pred,par,common,usesSupport} from "./support"
import {free,easy,utilities,app,goal,tyNames,tyBind,lbind} from "./logical"
import {Targs} from "./laws"
import {rawIn,tableUses} from "./matrices"
import {save,modules} from "./build"
import {clean} from "./modules"

const key=(k:string)=>un(k).replace(/^julia\./,"").replaceAll(".","_").replaceAll("@","").replaceAll("◌+ℤ◌","plusZ").replaceAll("◌-ℤ◌","minusZ").replaceAll("◌*ℤ◌","timesZ").replaceAll("◌>>=◌","bind").replaceAll("◌>>◌","seq").replaceAll("◌&&◌","and").replaceAll("◌||◌","or").replaceAll("◌++◌","append")
const named=(k:string)=>!k.includes("@")&&!(k.startsWith('"text.')&&k.includes("_bytes"))
function real(k:string){
  const s=signature(k),last=Math.max(-1,...s.params.keys())
  const vs=ids(last+1-s.params.size)
  let rhs=name(k)
  if(k==j("RegexTokens.◌>>=◌"))return "λ f g. "+name(k)+" f g"  // the open one is of Verbs
  if(k.includes("◌"))return "λ f g. f "+tail(k).replaceAll("◌","")+" g"
  let n=0
  for(let i=0;i<=last;i++){
    const v=s.params.get(i)
    rhs+=v?" {"+v+" = "+v+"}":" "+vs[n++]
  }
  if(k==j("Specific.START"))rhs="λ d b m. "+unpack("("+rhs+" d b m)")
  if(k==j("Specific.judged"))rhs="λ d b m s. "+rhs+" d b m "+pack("s")
  if(k==j("Specific.scored"))rhs="λ d b m e xs ys s. "+rhs+" d b m e xs ys "+pack("s")
  return abstraction(vs,rhs)
}
const val=(k:string)=>"f"+key(k)
const law=(k:string)=>"safe"+key(k)
const typeArgs=(ts:T[],proof:boolean,b:boolean)=>ts.flatMap(t=>proof?[type(t),pred(t,b)]:[type(t)])

const owners=new Map<string,string>()
const extra="from Prim.Native.Nat use suc, zero\nfrom std.Path use ◌≡◌, refl, subst\nfrom std.Bool use false, true, ◌&&◌, ◌||◌\nfrom std.List use ◌++◌\nfrom RattleIntegers.Integer use ◌+ℤ◌, ◌-ℤ◌, ◌*ℤ◌\nfrom julia.Verbs use ◌>>=◌, ◌>>◌"
function generate(k:string,x:Node,need:(file:string,n:string)=>void){
  const b=rawIn(k)
  const ps=helper(k)?[]:signature(k).tvars
  const vs=ps.length?" ("+ps.join(" ")+" : Type 0) →":""
  const title=["-- "+un(k),"abbrev pub "+val(k)+" :"+vs+" "+type(x.t)]
  const def=[val(k),...ps].join(" ")
  const concl=goal(x.t,def,b)
  const proof="pub "+law(k)+" : "+lbind+tyBind(ps)+" → "+concl
  const start=law(k)+" L"+tyNames(ps)+" = "
  const dep=(d:string,n:string)=>{need(d,n);return n}
  function emit(y:Node,n:number,p:boolean,asFn=false):string{
    const l=y.label,[f,a]=y.kids
    const valAt=(z:Node)=>emit(z,n,false)
    if(p&&easy(y.t,b))return free(y.t,easy(y.t,b)=="(λ _. tt)"?"tt":valAt(y),b)!
    if(l=="lam")return "(λ x"+n+(p?" hx"+n:"")+". "+emit(f,n+1,p)+")"
    if(l[0]=="#")return (p?"h":"")+"x"+(n-1-Number(l.slice(1)))
    if(l=="app"){
      const v=valAt(a)
      if(f.label=="lam"){
        const id="x"+n
        const arg="let "+id+" : "+type(a.t)+" = "+v+" in "
        const claim=p?"let h"+id+" : "+goal(a.t,id,b)+" = "+emit(a,n,true)+" in ":""
        const body=emit(f.kids[0],n+1,p)
        const ret=asFn?"let ans : "+(p?goal(y.t,emit(f.kids[0],n+1,false),b):type(y.t))+" = "+body+" in ans":body
        return "("+arg+claim+ret+")"
      }
      const u=emit(f,n,p,true)
      if(!p)return app(u,[v])
      const pa=f.label=="X.makeState_tvar"||f.label==j("Hash.mutable_id")?"tt":emit(a,n,true)
      return app(u,[v,pa])
    }
    if(l[0]=="!")return p?"("+l.slice(1)+"P L)":l.slice(1)+"V"
    if(l[0]=='"'){
      const d=dep(owners.get(l)!,p?law(l):val(l))
      return app(d,[...p?["L"]:[],...typeArgs(y.params,p,b)])
    }
    const symbol=l.split(" ")[0].slice(2)
    if(l.startsWith("S.lit "))return l.slice(6)
    if(l.includes(" "))return l.slice(l.indexOf(" ")+1)
    if(!tab.has(symbol))return "(S.denote "+l+")"
    const op=(p?"p":"v")+symbol
    const file=!p?"Ops":symbol.startsWith("tabulate")?"Tables":symbol.startsWith("matrix")?"Matrices":"Laws"
    const ts=Targs(symbol,y.t)
    return app(dep(file,op),[...p?["L"]:[],...typeArgs(ts,p,b||(["pair","fst","snd"].includes(symbol)&&ts[0]==ref&&ts[1]==j("State.Val")))])
  }
  if(!ps.length&&(!easy(x.t,b)||!named(k)))x=share(x,(i,node)=>{
    const id=key(k)+"Part"+i
    title.splice(title.length-1,0,"abbrev "+id+"V : "+type(node.t),id+"V = "+emit(node,0,false),
      id+"P : "+lbind+tyBind(ps)+" → "+goal(node.t,id+"V",b),id+"P L"+tyNames(ps)+" = "+emit(node,0,true))
    return "!"+id
  })
  const src=named(k)?real(k):emit(x,0,false)
  title.push(def+" = "+src)
  const body=easy(x.t,b)?free(x.t,par(def),b)!:emit(x,0,true)
  if(lifted.has(k))lift(k,x,emit(x,0,false),body,proof,start,title)
  else title.push(proof,start+body,"")
  return title.join("\n")
}
export function graphProof(plan:string[],graph:Map<string,Node>,ends:number[]){
  const all=[...graph.keys()]
  let at=0
  for(const [i,s] of plan.entries()){
    let file=0
    const prefix=["Load","Store","Apply","Struct","Call","Judge","Does","Outcome"][i]
    while(at<ends[i]){
      const lines:string[]=[]
      const deps=new Map<string,Set<string>>()
      // Keep the public module names stable as the graph grows.
      const root=at==ends[i]-1
      const tag=root?prefix:prefix+file++
      function need(f:string,n:string){
        if(f==tag)return
        if(!deps.has(f))deps.set(f,new Set())
        deps.get(f)!.add(n)
      }
      let size=0
      while(at<(root?ends[i]:ends[i]-1)&&size<130000){
        const k=all[at++]
        owners.set(k,tag)
        const e=generate(k,graph.get(k)!,need)
        lines.push(e)
        size+=e.length
      }
      const ds=[...deps].map(([f,ns])=>"from safe."+f+" use "+[...ns].join(", "))
      const code=[common(),utilities,usesSupport(),extra,"use safe.Small as S",...tableUses,...ds,"",...lines].join("\n")
      save(tag,clean(code));modules.push("pub mod "+tag)
    }
    console.log(s,owners.get(j(s)))
  }
}

// Two matches in the core return a polymorphic function. Specialisation
// commutes with each arm. Transport its certificate across this equation.
function lift(k:string,x:Node,expr:string,body:string,sig:string,start:string,out:string[]){
  const two=k==j("Globals.named_in"),q="lift"+key(k),pt="point"+key(k)
  const vs=two?"z x y":"z x"
  const pattern=data.get(j("State.Val"))!.map(c=>"("+[name(c.key),...ids(c.fields.length)].join(" ")+")")
  const args="(A : Type 0) (z : "+type(domain(x.t))+") (x"+(two?" y":"")+" : "+type(domain(after(x.t)))+")"
  out.push("abbrev "+q+" : (A : Type 0) → "+type(x.t),q+" A = "+expr,
    pt+" : "+args+" → "+q+" A "+vs+" ≡ "+val(k)+" A "+vs)
  for(const pat of pattern){
    if(two&&pat.includes(".def "))for(const v of pattern)out.push(pt+" A z "+pat+" "+v.replaceAll(" p"," w")+" = refl")
    else out.push(pt+" A z "+pat+(two?" y":"")+" = refl")
  }
  out.push(sig,start+"subst "+pred(x.t)+" {x = "+q+" A} {y = "+val(k)+" A} (λ i "+vs+". "+pt+" A "+vs+" i) "+body,"")
}
