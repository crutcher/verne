// Ordinary sums use a numeric tag and a spine of fields. A record needs
// only the spine. The five recursive sorts and native values have their
// own canonical encodings at the boundary of the generic fold.
import {T,arr,one,j,nat,list,option,unit,fn,family,records,data,ctors,generic,head,tail,char,str,bool} from "./core"
import {ty,name,ref,ordering,side,score} from "./types"
import {ids,tab,stem,fields,stored,deferred} from "./alphabet"
import {E,term,tc,last,turn,literal,spine,pair,canonical,tagNumber,prefix,save} from "./laws"
export const foreign=j("Names.Foreign"), effect=j("Verbs.Do")
export const isEnum=(d:string)=>!!data.get(d)?.every(c=>c.fields.length==0)
export const extraTypes="from terms.Text use tPrim_Native_Char_Char, tPrim_Native_String_String\nfrom terms.Tuple use prod3, prod4, prod5, prod6\n"
export const imports=(m:string,names:string[])=>"from own."+m+" use "+names.join(", ")+"\n"
const manual=new Set([nat,list,option,unit,bool,ref,ordering,side,score,str,char,foreign,effect,...family])
const tname=(d:string)=>"t"+stem(d)
const rels=(rs:string[])=>rs.reduceRight((y,x)=>"(Times "+x+" "+y+")","(Is (num 0))")
export const ordinary:string[]=[]
export function types(){
  const seen=new Set<string>(),defs:string[]=[]
  function visit(t:T){
    if(typeof t!="string"){t.forEach(visit);return}
    const d=t
    if(!t.startsWith('"')||manual.has(t)||seen.has(t))return
    seen.add(t)
    const row=records.get(d)
    const cs=data.get(d)
    if(row){
      const fs=row.map(f=>ty(f.ty))
      fs.forEach(visit)
      defs.push("abbrev pub "+tname(d)+" : Ty\n"+tname(d)+" = dataT "+name(d)+" (λ x. "+
        rels(fs.map((t,i)=>"(Rep "+tc(t)+" x."+row[i].key+")"))+")")
    }else if(cs?.length){
      const gen=generic.has(d),params=gen?"(A : Ty) → ":"", arg=gen?" A":""
      const src=gen?"("+name(d)+" (El A))":name(d)
      const rel="rel"+stem(d)
      const lines=["abbrev pub "+rel+" : "+params+src+" → V → Type 0"]
      for(const c of cs){
        const ts=fields(c).raw
        ts.forEach(visit)
        const vs=ids(ts.length)
        const value=vs.length?"("+name(c.key)+" "+vs.join(" ")+")":name(c.key)
        const body=ts.map((t,i)=>"("+(head(t)==d?rel+arg:"Rep "+tc(t))+" "+vs[i]+")")
        if(deferred(c.key))body[1]="(Later "+body[1]+")"
        lines.push(rel+arg+" "+value+" = tag "+tagNumber(c.key)+" "+rels(body))
      }
      lines.push("abbrev pub "+tname(d)+" : "+(gen?"Ty → ":"")+"Ty",tname(d)+arg+" = dataT "+src+" ("+rel+arg+")")
      defs.push(lines.join("\n"))
    }else return
    ordinary.push(d)
  }
  for(const d of [...records.keys(),...data.keys()])visit(d)
  save("Data",prefix()+extraTypes+defs.join("\n\n"))
}
export function introductions(){
  const out:string[]=[]
  for(const [d,fs] of records){
    if(d==unit||d==score)continue
    const ts=fs.map(f=>ty(f.ty)),n=ts.length
    const k="pack"+stem(d)
    if(tab.has(k))out.push(term(k,fn(ts,d),n,tab.get(k)!.rhs,spine(ts.map((_,i)=>last(n-i-1,"q"+i)))))
    for(const [i,f] of fs.entries()){
      const k="get"+stem(d)+"_"+f.key
      if(tab.has(k))out.push(term(k,fn([d],ts[i]),1,tab.get(k)!.rhs,turn(last(0,"q0"),"R".repeat(i)+"L")))
    }
  }
  for(const [d,cs] of data){
    const en="enum"+stem(d)
    if(tab.has(en)){
      if(d==foreign)out.push("abbrev pub "+en+" : {G : Ty} → "+name(d)+" → Term G tNames_Foreign\n"+en+" x = literal tNames_Foreign x (foreign x) refl")
      else out.push("abbrev pub "+en+" : {G : Ty} → "+name(d)+" → Term G "+tc(d)+"\n"+cs.map((c,i)=>
        en+" "+name(c.key)+" = record { code = C.fork (C.lit "+i+") (C.lit 0); mean = λ g. "+name(c.key)+"; ok = λ g e h. make (litE refl) (litE refl) }").join("\n"))
    }
    if(d==effect)continue
    for(const c of cs){
      const k="make"+stem(c.key)
      if(!tab.has(k))continue
      const args=fields(c).raw,n=args.length,exact=canonical(d)
      const xs=args.map((t,i)=>{
        const a=last(n-i-1,"q"+i)
        if(exact && (head(t)==ref||head(t)==list))a.p="(change "+a.p+" ("+(head(t)==ref?"toRef":"toText")+" p"+i+"))"
        return a
      })
      const body=pair(literal(tagNumber(c.key)),d==foreign?xs[0]:spine(xs,exact),exact)
      out.push(term(k,deferred(c.key)?fn(stored(c.key,args),d):ty(c.ty),n,name(c.key),body,tab.get(k)!.params))
    }
  }
  save("Intro",prefix()+extraTypes+imports("Data",ordinary.map(tname))+"from terms.Table use foreign\n"+out.join("\n"))
}
