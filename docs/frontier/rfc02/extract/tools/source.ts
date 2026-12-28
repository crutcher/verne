// Read equations, keeping the head patterns separate from the body.
// We only accept a fragment of AnTT. In particular a fresh syntactic
// form must not silently lose its arguments. Rattle checks the result
// against a call to the original function, including its patterns.
import {readFileSync} from "node:fs"
import {resolve} from "node:path"
import {project} from "../../evaluator/find"

export const root = resolve(import.meta.dir,"..")
export const definition = resolve(process.env.DEFINITION ?? root+"/../definition")
const mounts = JSON.parse(project("reader")).mounts
export const read = (path:string) => readFileSync(path,"utf8")
const cache = new Map<string,string>()
export function source(mod:string) {
  if (!cache.has(mod)) {
    const [pkg,name] = mod.includes(".") ? mod.split(".") : ["julia",mod]
    const dir = pkg === "julia" ? definition : mounts[pkg]
    // This subset needs no comments within string literals.
    cache.set(mod,read(dir+"/src/"+name+".antt").replace(/--.*$/gm,""))
  }
  return cache.get(mod)!
}

export type Term = {op:string, args:Term[]}
export const term = (op:string,...args:Term[]):Term => ({op,args})
export function print(t:Term):string {
  return t.args.length ? "("+[t.op,...t.args.map(print)].join(" ")+")" : t.op
}
const precedence:Record<string,number> = {
  "→":1,"×":2,"∷":3,"||":4,"&&":5,"+":6,"-":6,"*":7,"/":7,"%":7,"^":8,
}
const right = new Set(["→","×","∷","^"])
export class Parser {
  words:string[]
  index=0
  constructor(s:string) {
    this.words=s.match(/"(?:\\.|[^"\\])*"|[\p{L}0-9_′'?]+(?:\.[\p{L}0-9_′'?]+)*|&&|\|\||[^\s]/gu)??[]
  }
  get next():string { return this.words[this.index] }
  take(w?:string) {
    const s=this.words[this.index++]
    if (!s || (w && s!==w)) throw Error("expected "+(w??"term")+" near "+this.words.slice(this.index-2,this.index+3).join(" "))
    return s
  }
  atom():Term {
    const w=this.take()
    if (w==="(") {
      let t=this.expr()
      if (this.next===",") {
        this.take()
        t=term(",",t,this.expr())
      }
      this.take(")")
      return t
    }
    if (w==="[") { this.take("]"); return term("[]") }
    if (w==="do") return this.program()
    if (w==="let") {
      const pat=this.atom()
      this.take("=")
      const x=this.expr()
      this.take("in")
      return term(w,pat,x,this.expr())
    }
    if (w==="λ") {
      const ns:Term[]=[]
      while(this.next!==".") ns.push(term(this.take()))
      this.take()
      return term(w,term("params",...ns),this.expr())
    }
    if (w==="record") {
      const base=this.next==="{" ? term("_") : this.atom()
      this.take("{")
      const fields:Term[]=[]
      while(this.next!=="}") {
        const field=this.take()
        this.take("=")
        fields.push(term(field,this.expr()))
        if(this.next===";") this.take()
      }
      this.take()
      return term(w,base,...fields)
    }
    if(w==="elim"){
      const head=this.atom(),arms:Term[]=[]
      this.take("[")
      while(this.next!=="]"){
        if(this.next==="|")this.take()
        const pat=this.expr()
        this.take("↦")
        arms.push(term("arm",pat,this.expr()))
      }
      this.take()
      return term(w,head,...arms)
    }
    if (["do","elim","where","{","|"].includes(w)) throw Error(w+" expression")
    return term(w)
  }
  program():Term {
    if(this.words[this.index+1]!=="←"){
      const e=this.expr()
      if(this.next===";")throw Error("statement without a name")
      return e
    }
    const n=this.take(); this.take("←")
    const call=this.expr(); this.take(";")
    return term("bind",term(n),call,this.program())
  }
  expr(min=1):Term {
    let t=this.atom()
    while (this.next && ![")",",",";","}","in","]","|","↦"].includes(this.next)) {
      const p=precedence[this.next]??10
      if(p<min) break
      if(p===10) {
        if(this.next===".") {this.take();t=term("."+this.take(),t)}
        else t.args.push(this.atom())
      } else {
        const op=this.take()
        t=term(op,t,this.expr(p+(right.has(op)?0:1)))
      }
    }
    return t
  }
  all() {
    const e=this.expr()
    if (this.next) throw Error("trailing "+this.next)
    return e
  }
}
export type Row = {mod:string,fn:string,lhs:string,rhs:string}
// A `do` over several lines: each line that stands as far in as the first is a statement of its own.
function statements(s:string) {
  const [head,...lines]=s.split("\n").filter(l=>l.trim())
  if(head!=="do"||!lines.length)return s
  const depth=(l:string)=>l.length-l.trimStart().length
  return "do "+lines.map((l,i)=>(i&&depth(l)===depth(lines[0])?"; ":"")+l.trim()).join(" ")
}
export function rows(mod:string,fn:string) {
  // Each top-level clause has its own unindented left hand side.
  const matches=source(mod).matchAll(new RegExp("^("+fn+"(?: [^=\\n]+)?) = ?([^\\n]*(?:\\n[ \\t]+[^\\n]*)*)","gm"))
  return Array.from(matches,([,lhs,rhs]):Row=>({mod,fn,lhs,rhs:statements(rhs.trim())}))
}
export const eq = (s:string) => new Parser(s).all()
export function signature(mod:string,fn:string):Term[] {
  const sig=source(mod).match(new RegExp("^abbrev pub "+fn+" : (.+)$","m"))?.[1]
  if(!sig) throw Error("no simple signature "+mod+"."+fn)
  const ts:Term[]=[]
  let t=eq(sig)
  while(t.op==="→") {ts.push(t.args[0]); t=t.args[1]}
  return [...ts,t]
}

export type Primitive = Row & {name:string,kind:string,group:string,classification:string,count:number}
export function primitives():Primitive[] {
  const table=read(definition+"/table.tsv").trimEnd().split("\n").slice(1).map(l=>l.split("\t"))
  const methods:Record<string,string[]> = {
    Bits:["two","test","one","convert","lossy","quotient","checked_quotient","shift"],
    Floats:["one_float","two_floats","test_floats","three_floats","convert_floats"],
    Calls:["builtin","foreign","run_intrinsic"], Runtime:["runtime"], PCRE:["pcre"],
    Outside:["outside"], Intrinsics:["intrinsic"], Memory:["peek"],
  }
  const handlers=new Map<string,Row[]>()
  for(const [mod,fns] of Object.entries(methods)) for(const fn of fns) for(const r of rows(mod,fn)) {
    const key=r.lhs.split(" ")[fn==="pcre"?3:fn==="peek"?2:1]?.replace(/^N\./,"").replace(/\)$/,"")
    if(!key || key==="_") continue
    if (!handlers.has(key)) handlers.set(key,[])
    handlers.get(key)!.push(r)
  }
  return table.filter(row=>row[10]!=="-").map(row=>{
    const [name,kind]=row
    const hits=handlers.get(name)
    if (!hits?.length) throw Error("missing row "+name)
    return {...hits[0],name,kind,classification:row[3],group:row[10],count:hits.length}
  })
}
