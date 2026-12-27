// Run the quotation phase on an existing standalone work/roots.
// Keep changes to the shared translator in a scratch TypeScript copy.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"

// Read type parameters in order from the declaration. In a simple sum,
// every constructor must return the family applied to those parameters.
const support = String.raw`
const params = new Map<string,string[]>()
export const groups = new Map<string,string[]>()
for(const line of readFileSync("work/roots","utf8").split("\n")) {
  if (/^(data|record) /.test(line)) {
    const ds = line.match(/"[^"]+"/g)!
    const ps = Array.from(line.matchAll(/\((\w+) : Type [^)]*\)/g),m=>m[1])
    for(const d of ds) {
      groups.set(d,ds)
      params.set(d,ps)
    }
  }
  // Read unfoldable bodies too. The generated equation opens
  // the sealed definition at the reference to its original name.
  const m = /^sealed ("[^"]+") .*↦ ("[^"]+\.@unfolding")(?: \{[^}]*\})?\]$/.exec(line)
  if (m && !m[1].startsWith('"Prim.') && raw.has(m[2])) {
    raw.set(m[1],raw.get(m[2])!)
    sig.set(m[1],sig.get(m[2])!)
  }
}
// A computational lens keeps the two functions. Projection of a law
// will now fail. Any live path term must still be translated below.
const lens = records.get('"Rattle.facts.specs.Lemmas.Lens.Lens"')!
if (lens.map(f=>f.key).join()!=="get,set,get-set,set-get,set-set") throw Error("Lens changed")
lens.splice(2)
export const familyType=(d:string,a:T[])=>one([d,...a])
export function formals(d:string) {
  const ps=params.get(d)??[]
  if (data.get(d)?.some(c=>show(split(c.ty,"→").at(-1)!)!=show(familyType(d,ps))))
    throw Error("indexed family "+d)
  return ps
}
export function bindings(d:string,a:T[]) {
  const ns=formals(d)
  if(ns.length!=a.length)throw Error("arity of "+d)
  return new Map<string,T>(ns.map((n,i)=>[n,a[i]]))
}
`

// The parser recurses into nested applications. Read long, closed
// tables of naturals iteratively and use the existing listnum tag.
const literal = String.raw`
  const src=raw.get(k)!
  if (src.length>25000 && s.type[0]==list && s.type[1]==nat) {
    const xs = Array.from(src.matchAll(/"std\.List\.Defs\.◌∷◌" \(\\nat (\d+)\) /g),m=>m[1])
    const text=xs.map(n=>'"std.List.Defs.◌∷◌" (\\nat '+n+') ').join('(')
    if(xs.length && src==text+'"std.List.Defs.[]"'+')'.repeat(xs.length-1))
      return node(tag("listnum",s.type,"w0",[],[type(s.type)])+" [ "+xs.join(", ")+" ]",s.type)
  }
`
// A mutually defined pair may use two matches on the same history.
// Inspect the final lambda. Each component either applies a local
// eliminator or contains its match inline. Return both functions, even
// when a caller projects only one. Refuse an unfamiliar let shape.
const namedMatches = `
    const defs=new Map<string,T[]>()
    let out=t
    while(out[0]=="let"){
      if(out[3][0]!="elim")throw Error("non-eliminator in "+k)
      defs.set(out[1] as string,out[3] as T[])
      out=out[4]
    }
    if(out[0]!="λ")throw Error("missing history arguments in "+k)
    const ns0=out[1] as string[], rhs=out[2] as T[]
    const seen=new Set<string>()
    function inline(e:T[],names:string[]){
      const name=e[0] as string
      if(!defs.has(name))return e
      if(show(names)!=show(e.slice(1)))throw Error("unexpected eliminator arguments in "+k)
      seen.add(name)
      return [...defs.get(name)!,...e.slice(1)]
    }
    if(rhs[0]=="#"){
      if(params.length||ns.length||ns0.length!=2||rhs.length!=3||r[0]!="×"||r.length!=3)
        throw Error("unexpected history product in "+k)
      const parts=rhs.slice(1).map(([i,v],j)=>{
        if(i!=String(j))throw Error("unexpected history field in "+k)
        const names=ns0.concat(v[0]=="λ"?v[1] as string[]:[])
        const e=inline((v[0]=="λ"?v[2]:v) as T[],names)
        if(e[0]!="elim")throw Error("expected a component match in "+k)
        const part=matrix(k,["λ",names,e],r[j+1])
        return apply(part,node("#0",history))
      })
      if(seen.size!=defs.size)throw Error("unused history definition in "+k)
      const pair=node("S.pair",fn([r[1],r[2]],r))
      return lams([history],parts.reduce(apply,pair))
    }
    inline(rhs,ns0)
    if(defs.size!=1||seen.size!=1)throw Error("unexpected history let in "+k)
`

function adapt(dir:string,gen:string) {
    mkdirSync(dir,{recursive:true})
    function copy(name:string, ...edits:[string,string][]) {
        let s = readFileSync(gen+"/"+name+".ts","utf8")
        for (const [from,to] of edits) {
            if (!s.includes(from)) throw Error("Translator changed in "+name+" near "+from)
            s = s.replaceAll(from,to)
        }
        if (name=="core") s += support
        else if (name!="types") s = 'import {formals,familyType,bindings,groups} from "./core"\n' + s
        writeFileSync(dir+"/"+name+".ts",s)
    }
    // Intrinsics.below is a comparison. It is unrelated to rec_below.
    copy("core",[`k!='"RattleIeee.Compare.below"'`,`k!='"RattleIeee.Compare.below"' && k!='"Rattle.base.specs.Intrinsics.below"'`])
    copy("types")
    copy("alphabet",
        ["family.includes(d)?family:[d]","groups.get(d)??[d]"],
        ['fn([d],ts[fs.findIndex(x=>x.key==f)]),"λ x. x."+f','fn([familyType(d,formals(d))],ts[fs.findIndex(x=>x.key==f)]),"λ x. x."+f,formals(d)'],
        ["fn(ts,d),abstraction(ids(fs.length)","fn(ts,familyType(d,formals(d))),abstraction(ids(fs.length)"],
        ['.join("; ")+" }")','.join("; ")+" }"),formals(d)'],
        ['generic.has(d)?["A"]:[]','formals(d)'],
        ['a:T="A"','a:T[]=formals(c.owner)'],
        ['new Map([["A",a]])','bindings(c.owner,a)'],
        ['genericD=generic.has(d)','ps=formals(d)'],
        ['genericD?[d,"A"]:d','familyType(d,ps)'],
        ['genericD?["A","R"]:["R"]','[...ps,"R"]'])
    const args = 'a=xs.splice(0,formals(d).length).map(ty)'
    const source:[string,string]=['generic.has(d)?[d,a]:d','familyType(d,a)']
    copy("quote",
        ["arrow(x.t,ty(field.ty))","arrow(x.t,subst(ty(field.ty),bindings(d,arr(x.t).slice(1))))"],
        ["fs.map(f=>ty(f.ty))","fs.map(f=>subst(ty(f.ty),bindings(head(t),arr(t).slice(1))))"],
        ["  let t=body(k)",literal+"  let t=body(k)"],
        ["const m=ms[ds.indexOf(d)]",`const motive=(p:T)=>typeof p=="string" ? body(p) : p
    const m=motive(ms[ds.indexOf(d)])
    if(ms.some((p,i)=>ds[i]!=d && ty(motive(p)[2])!=unit)) {
      const rs=ms.map(p=>{
        const z=motive(p)
        if(z[0]!="λ" || uses(z[2],z[1][0])) throw Error("dependent mutual fold")
        return ty(z[2])
      })
      const ts=ds.flatMap((dd,i)=>data.get(dd)!.map(c=>fn(c.fields.flatMap(x=>{
        const t=ty(x),j=ds.indexOf(head(t))
        return j<0 ? [t] : [t,rs[j]]
      }),rs[i])))
      return call(g,node("mutual "+d,fn([...ts,d],rs[ds.indexOf(d)])),xs)
    }`],
        ['a=generic.has(d)?ty(xs.shift()!):"A"',args],source,
        ['if(generic.has(c.owner))','if(formals(c.owner).length)'],
        ['new Map([["A",out[1]]])','bindings(c.owner,arr(out).slice(1))'],
        ['selected(a,unit,r','selected(a,[],r'])
    copy("lazy",['selected(d:string,a:T,','selected(d:string,a:T[],'],source)
    copy("history",
        ['export function matrix(k:string){','export function matrix(k:string,input?:T,component?:T):Node{'],
        ['const {d,params,history,r,b}=helperType(k)','const {d,params,history,r:result,b}=helperType(k)\n  const r=component??result'],
        ['let t=body(k)','let t=input??body(k)'],
        ['    const e=t[3] as T[]',namedMatches+'    const e=t[3] as T[]'],
        ['g.filter(x=>!x.b&&uses(value,x.n))','g.filter(x=>!x.b&&get(g,x.n)===x&&uses(value,x.n))'],
        ['{n:x,as:"z.0",t:unit}','{n:x,as:"z.0",t:one(indexed(d,history[1] as string))}'],
        // An even index takes a result out of the child table. Any
        // remaining projections select fields of the result itself.
        ['const path=t.slice(2) as string[],n=',`const all=t.slice(2) as string[], stop=all.findIndex(s=>+s%2===0)+1
          if(!stop)throw Error("unprojected history")
          const path=all.slice(0,stop),n=`],
        ['return n\n        }','return all.length==stop?n:[".",n,...all.slice(stop)]\n        }'],
        ['a=d==list||d==option?ty(xs.shift()!):"A"',args],
        ['binding=binder(g,n,d)','binding=binder(g,n,familyType(d,a))'])
}

export async function quoteAll(work:string,gen:string) {
    const dir = work+"/quoter"
    adapt(dir,gen)
    process.chdir(work)
    const core = await import(dir+"/core.ts")
    const {compile} = await import(dir+"/quote.ts")
    const history = await import(dir+"/history.ts")
    const alphabet = await import(dir+"/alphabet.ts")
    const root = '"Rattle.eval.specs.EvalIr.move"'
    const terms = new Map()
    const labels = new Set<string>()
    let nodes=0
    function visit(n:any) {
        if (n.label.startsWith('"') && !terms.has(n.label)) throw Error("Missing "+n.label)
        labels.add(n.label.split(" ")[0])
        nodes++
        n.kids.forEach(visit)
    }
    for (const k of core.reach([root])) {
        if (k==='"std.Path.refl"') continue // Only referenced by the omitted laws.
        const term = compile(k)
        visit(term)
        terms.set(k,term)
    }
    if (!terms.has(root) || !terms.has('"Rattle.facts.specs.Lemmas.State.bind_step"'))
        throw Error("Missing root or bind_step")
    writeFileSync(work+"/work/labels",[...labels].sort().join("\n")+"\n")
    console.log(terms.size,"definitions,",nodes,"quoted nodes before simplification")
    return {core,history,alphabet,terms,root}
}
