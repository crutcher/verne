// Read precisely the subset of standalone core used by the three roots.
// Like before/core.ts we discard universe arguments (everything is at 0).
// Quoted names stay quoted in the tree, including local lets like "nth.@elim".
import {readFileSync} from "node:fs"
export type T = string | T[]
export const show = (x:T):string => typeof x == "string" ? x : "("+x.map(show).join(" ")+")"
export const one = (xs:T[]):T => xs.length == 1 ? xs[0] : xs
export const arr = (x:T):T[] => typeof x == "string" ? [x] : x
export const j = (s:string) => '"julia.'+s+'"'
export const un = (s:string) => s.slice(1,-1)
export const tail = (s:string) => un(s).split('.').at(-1)!
export const nat = '"Prim.Native.Nat.ℕ"', list = '"std.List.Defs.List"', option = '"std.Option.Option"'
export const unit = '"Prim.Unit"', char = '"Prim.Native.Char.Char"', str = '"Prim.Native.String.String"', bool = '"std.Bool.Bool"'
export const family = ["Ty","Var","Val","Place","Vals"].map(k=>j("State."+k))
export function parse(s:string):T {
  const a = s.match(/"(?:\\.|[^"\\])*"|[(){};]|[^\s(){};"]+/gu)!
  let i = 0
  function seq(stop:string[]):T {
    const xs:T[]=[]
    while(i<a.length && !stop.includes(a[i])) {
      const w=a[i++]
      if(w=="("){ xs.push(seq([")"])); i++ }
      else if(w=="{"){ while(a[i++]!="}") if(i>a.length)throw Error(w) }
      else if(w=="λ"){
        let names:string[]=[]
        while(!a[i].endsWith("."))names.push(a[i++])
        names.push(a[i++].slice(0,-1))
        xs.push(["λ",names,seq(stop)])
      } else if(w=="let"){
        const key=a[i++]; i++
        const ty=seq(["="]); i++
        const value=seq(["in"]); i++
        xs.push(["let",key,ty,value,seq(stop)])
      } else if(w=="record"){
        i++
        const r:T[]=["#"]
        while(a[i]!="}"){
          const field=a[i++];i++
          r.push([field,seq([";","}"])])
          if(a[i]==";")i++
        }
        i++
        xs.push(r)
      } else if(w.startsWith(".")){
        xs.push([".",xs.pop()!,...w.slice(1).split(".")])
      } else if(w==")"||w=="}"||w==";")throw Error("unexpected "+a.slice(i-8,i+3))
      else if(!w.startsWith('"') && w.includes(".")) xs.push([".",...w.split(".")])
      else xs.push(w)
    }
    if(!xs.length) throw Error("empty "+a.slice(i-10,i+5))
    return one(xs)
  }
  return seq([])
}
export function subst(t:T,m:Map<string,T>):T {
  if(!m.size)return t
  if(typeof t=="string")return m.get(t)??t
  if(t[0]=="λ"||t[0]=="let"){
    const o=new Map(m)
    for(const x of arr(t[1]))o.delete(x as string)
    return [t[0],t[1],...t.slice(2,-1).map(x=>subst(x,m)),subst(t.at(-1)!,o)]
  }
  if(t[0]=="#")return ["#",...t.slice(1).map(([f,x])=>[f,subst(x,m)])]
  if(t[0]==".")return [".",subst(t[1],m),...t.slice(2)]
  return t.map(x=>subst(x,m))
}
export function split(t:T,op:string):T[]{
  const out:T[]=[], tmp:T[]=[]
  for(const x of arr(t))if(x==op){out.push(one(tmp.splice(0)))}else tmp.push(x)
  return [...out,one(tmp)]
}
export const fn=(xs:T[],end:T):T=>xs.reduceRight<T>((b,a)=>["→",a,b],end)
export const head=(t:T):string=>arr(t)[0] as string
export const bind=(t:T)=>Array.isArray(t)&&t[1]==":"
export type Field = {key:string,ty:T}
export type Ctor = {key:string,ty:T,fields:T[],owner:string}
export const records=new Map<string,Field[]>(), data=new Map<string,Ctor[]>(), ctors=new Map<string,Ctor>()
export const generic=new Set([list,option,j("Verbs.Do"),j("Verbs.Got")])
export const sig=new Map<string,string>(),raw=new Map<string,string>()
let recordKey=""
for(const line of readFileSync("work/roots","utf8").split("\n")){
  if(!line.startsWith(" "))recordKey=""
  let m=line.match(/^(record|data) ("[^"]+")/)
  if(m){
    if(m[1]=="record"){recordKey=m[2];records.set(recordKey,[])}
    else data.set(m[2],[])
  }else if(recordKey && (m=line.match(/^  (\S+) : (.*)$/))){
    records.get(recordKey)!.push({key:m[1],ty:parse(m[2])})
  }else if((m=line.match(/^  ("[^"]+") : (.*)$/))){
    const parts=split(parse(m[2]),"→"), owner=head(parts.pop()!)
    const c={key:m[1],ty:parse(m[2]),fields:parts,owner}
    ctors.set(c.key,c)
    if(!data.has(owner))data.set(owner,[])
    data.get(owner)!.push(c)
  }else if((m=line.match(/^("[^"]+") (?:\{[^}]*\} )?: (.*)$/)))sig.set(m[1],m[2])
  else if((m=line.match(/^("[^"]+") = (.*)$/)))raw.set(m[1],m[2])
}
// Quote the proved factorization in Filter. The emitter must compose
// its equation with Filter.agrees before any caller can use the result.
export const filtered = '"own.Filter.filtered"'
raw.set(j("Choice.candidates"),filtered)
const bodies=new Map<string,T>()
export function body(k:string):T{
  if(!bodies.has(k))bodies.set(k,parse(raw.get(k)!))
  return bodies.get(k)!
}
export const isType=(k:string)=>sig.get(k)?.includes("Type ") && /(?: : |→ |^)Type [^ ]+$/.test(sig.get(k)!)
export const callable=(k:string)=>raw.has(k) && !k.startsWith('"Prim.') && (!k.startsWith('"own.')||k.startsWith('"own.Filter.')) && !rec(k) && !isType(k)
export const direct=(k:string)=>new Set(Array.from(raw.get(k)!.matchAll(/"(?:\\.|[^"\\])*"/g),m=>m[0]).filter(callable))
export const targets=["Lists.nth","Maps.get","Maps.put","Hash.scrambled","Written.written_ty","Verbs.perform","Calls.run_intrinsic","Choice.is_below","Step.settled","Step.move","Choice.ours"].map(j)
export function reach(keys:string[]){
  const seen=new Set<string>()
  function visit(k:string){
    if(seen.has(k))return
    for(const d of direct(k))visit(d)
    seen.add(k)
  }
  keys.forEach(visit)
  return seen
}
export function rec(k:string){return k!='"RattleIeee.Compare.below"' && /\.(?:rec_below|below|Below|@belows)"$/.test(k)}
