// Quote the current definitions in dependency order. Each term packages
// its meaning and the proof for running its instructions.
import {simplify} from "./simplify"
import {filtered,T,arr,j,raw,reach,show,targets,un,unit,nat,list,option,bool,data} from "./core"
import {Node,apply,compile,lams,lifted,node} from "./quote"
import {after,header,imports,name,ordering,ref,side,signature,type} from "./types"
import {ids,recordTag,stem,tab} from "./alphabet"
import {equation,key,size,eqKey,named} from "./print"
import {clean} from "./modules"

const basic = new Map([
  [nat,"natT"], [unit,"unitT"], [list,"listT"], [option,"optionT"],
  [bool,"boolT"], [ref,"refT"], [ordering,"orderT"], [side,"sideT"], ["→","arr"],
])

export function typeCode(t:T):string {
  const [k,...xs] = arr(t) as [string,...T[]]
  const head = basic.get(k) ?? (k == "×" ? (xs.length == 2 ? "prod" : "X.prod" + xs.length)
    : k.startsWith("History") ? "X.h" + k.slice(1)
    : k.startsWith('"') ? "X.t" + stem(k) : k)
  return xs.length ? "(" + [head,...xs.map(typeCode)].join(" ") + ")" : head
}

// El need not be injective. Supply the actual type codes, even when
// different codes could have the same mathematical interpretation.
const branches = new Map([...data].map(([k,cs]) => ["fold"+stem(k),cs.length]))
branches.set("foldChar",1)
function tagArgs(label:string,t:T) {
  const args = (names:string[],xs:T[]) => {
    if (xs.length != names.length || xs.some(x => !x)) throw Error("arguments for "+label)
    return names.map((p,i) => " {"+p+" = "+typeCode(xs[i])+"}").join("")
  }
  switch (label) {
    case "S.nil": case "S.nothing": return args(["A"],[t[1]])
    case "S.cons": case "S.just": return args(["A"],[t[1]])
    case "D.foldList": return args(["A","R"],[t[2][1][1],t[1][1]])
    case "D.foldNat": return args(["R"],[t[1][1]])
    case "S.foldList": case "S.foldOption": return args(["A","R"],[t[2][1][1],t[1]])
  }
  if (!label.startsWith("X.")) return ""
  const tag = label.slice(2).split(" ",1)[0]
  const ps = tab.get(tag)!.params
  if (!ps.length) return ""
  if (tag.startsWith("tabulate")) {
    const names = tag == "tabulateList" ? ["A","R"] : tag == "tabulateNat" ? ["R"] : ps
    return args(names,arr(t[1][1]).slice(1))
  }
  if (tag.startsWith("field")) return args(ps,arr(t[1]).slice(1))
  if (tag.startsWith("tuple")) return args(ps,arr(after(t,ps.length)).slice(1))
  if (tag.startsWith("make")) {
    while (t[0] == "→") t = t[2]
    return args(ps,[t[1]])
  }
  if (branches.has(tag)) {
    const tail = after(t,branches.get(tag)!)
    return args(ps,ps.length == 2 ? [tail[1][1],tail[2]] : [tail[2]])
  }
  throw Error("unhandled scheme "+tag)
}

const args = (ts:T[]) => ts.map(t => " "+typeCode(t)).join("")
const link = (x:Node) => "(link ("+key(x.label)+args(x.params)+"))"
const refEq = (x:Node,i:string) => "("+eqKey(x.label)+args(x.params)+" "+i+")"
const vars = (k:string) => signature(k).tvars
const params = (k:string) => vars(k).map(x => " "+x).join("")
const bind = (k:string) => vars(k).length ? "("+vars(k).join(" ")+" : Ty) → " : ""
const law = (k:string) => equation(k).replace(" : Type 0) → "," : Ty) → ")
  .replace(/\{(\w+) = \1\}/g,"{$1 = El $1}")

// Only share expressions in the same typed context.
function body(root:Node) {
  type Part = {id:number, x:Node, g:string, kids:Part[], uses:number, weight:number, alias?:string}
  const seen = new Map<string,Part>()
  function intern(x:Node,g:string):Part {
    const h = x.label == "lam" ? "(prod "+g+" "+typeCode(x.t[1])+")" : g
    const kids = x.kids.map(c => intern(c,h))
    const id = [g,show(x.t),x.label,kids.map(c=>c.id).join(","),show(x.params)].join("|")
    if (!seen.has(id)) {
      seen.set(id,{id:seen.size,x,g,kids,uses:0,weight:0})
      for (const c of kids) c.uses++
    }
    return seen.get(id)!
  }
  function text(x:Node,parts?:Part[]):string {
    const child = (i:number) => parts ? showPart(parts[i]) : text(x.kids[i])
    const k = x.label
    if (k == "S.powN" && !process.env.SINGLE_POWER) return "(P.wide)"
    if (k[0] == "#") return k == "#0" ? "top" : "(L.variable "+ids(+k.slice(1)).reduce(y=>"(L.there "+y+")","L.here")+")"
    if (k[0] == '"') return link(x)
    if (k == "app") return "(app {A = "+typeCode(x.kids[1].t)+"} "+child(0)+" "+child(1)+")"
    if (["choose","both","either"].includes(k)) return "(D."+k+(k=="choose"?" {A = "+typeCode(x.t)+"}":"")+" "+x.kids.map((_,i)=>child(i)).join(" ")+")"
    if (k == "hold" || k == "force") return "("+k+" {A = "+typeCode(k=="hold"?x.kids[0].t:x.t)+"} "+child(0)+")"
    if (k == "lam") return "(lam "+child(0)+")"
    return "("+k+tagArgs(k,x.t)+")"
  }
  const showPart = (p:Part):string => p.alias ?? text(p.x,p.kids)
  if (size(root) < 8000) return text(root)
  const tree = intern(root,"unitT"), lines:string[] = []
  for (const p of seen.values()) {
    p.weight = p.kids.length ? 1+p.kids.reduce((n,c)=>n+c.weight,0) : size(p.x)
    if (p.uses < 2 || p.weight < 12) continue
    const s = showPart(p), t = typeCode(p.x.t)
    if (s.length*(p.uses-1) < p.g.length+t.length+70) continue
    p.alias = "shared"+p.id
    lines.push("let "+p.alias+" : Term "+p.g+" "+t+" = "+s+" in")
    p.weight = 1
  }
  return "\n  "+[...lines,showPart(tree)].join("\n  ")
}

// The wrapper must prove the equation against the translated term.
// Only fully applied functions run their native operation.
const wrappers = new Map([
  [j("Maps.get"), "M.quick A"],
  [j("Maps.side"), "Order.quick"],
  [j("Maps.put"), "Put.quick A"],
  [j("Choice.first_in"), "F.quick"],
  [j("Lists.same"), "T.quick"],
  [j("Lists.upto"), "U.quick A"],
  [j("Globals.own"), "E.quick"],
  [j("Globals.used_by"), "Imports.used"],
  [j("Globals.exported"), "Imports.exportsName"],
  [j("Choice.removed"), "E.deletions"],
  [j("Types.same_ty"), "B.quick"],
  [j("Types.same_val"), "N.val"],
  [j("Lists.join"), "J.quick A"],
  ['"std.List.Defs.◌++◌"', "J.standard A"],
  [j("Lists.len"), "Cells.count A"],
  [j("Types.given"), "Cells.values"],
  [j("Types.has_ty"), "B.search"],
  [j("Types.alike"), "B.names"],
  [j("Types.members"), "B.add"],
  [j("Types.union_of"), "Unions.quick"],
  [j("Choice.another"), "H.quick"],
  [j("Types.any_free"), "Ground.free"],
  [j("Choice.tight"), "Ground.pin"],
  ['"own.Filter.sift"', "G.quick"],
])

function share(k:string,t:string) {
  // The closed operator builds its eliminator before seeing either
  // operand. Reuse that closure across separate invocations.
  if (k == j("Verbs.◌>>=◌")) return "(Give.quick A B (Y.mark ("+t+")) refl)"
  if (k == j("Choice.below_by") || k == j("Choice.ask")) return "(Y.mark ("+t+"))"
  if (k == j("Types.super_of")) return "(Y.two ("+t+"))"
  return k == j("Choice.choose") ? "(Y.three ("+t+"))" : t
}

function define(k:string,x:Node) {
  const code = body(x)
  const wrap = wrappers.get(k)
  const term = wrap ? "("+wrap+" ("+code+") refl)" : code
  return ["-- "+un(k), "abbrev pub "+key(k)+" : "+bind(k)+"Term unitT "+typeCode(x.t),
    key(k)+params(k)+" = "+share(k,term),""].join("\n")
}

// The checker returned two matches with a type argument after the match.
// These two equations need a proof by cases at the original interface.
function raised(k:string,x:Node) {
  const s = signature(k), two = k == j("Globals.named_in"), point = "point"+key(k)
  const lhs = "mean ("+key(k)+" A) tt", tail = two ? " x y" : " x"
  const cases = data.get(j("State.Val"))!.map(c => "("+[name(c.key),...ids(c.fields.length)].join(" ")+")")
  const v = "(A : Ty) (z : "+type(s.type[1])+") ("+tail.trim()+" : "+type(s.type[2][1])+")"
  const lines = [define(k,x),point+" : "+v+" → "+lhs+" z"+tail+" ≡ "+name(k)+" z"+tail+" {A = El A}"]
  for (const p of cases) {
    if (two && p.includes(".def ")) {
      for (const q of cases) lines.push(point+" A z "+p+" "+q.replaceAll(" p"," w")+" = refl")
    } else lines.push(point+" A z "+p+(two?" y":"")+" = refl")
  }
  lines.push(law(k).split("\n")[0],eqKey(k)+" A = λ i z"+tail+". "+point+" A z"+tail+" i","")
  return lines.join("\n")
}

function composer() {
  const proved = new Set<string>(), composed = new Set<string>(), cost = new Map<string,number>()
  return (k:string,x:Node,first:boolean,need:(d:string,s:string)=>void) => {
    if (k==j("Choice.candidates")) {
      need(filtered,key(filtered))
      need(filtered,eqKey(filtered))
      composed.add(k); proved.add(k)
      return ["abbrev pub "+key(k)+" : Term unitT "+typeCode(x.t),
        key(k)+" = "+key(filtered),law(k).split("\n")[0],
        eqKey(k)+" = "+eqKey(filtered)+" ∙ Jown_Filter.agrees",""].join("\n")
    }
    if (k==j("Lists.nth")){
      proved.add(k)
      return "abbrev pub qLists_nth : "+bind(k)+"Term unitT "+typeCode(x.t)+"\nqLists_nth = index\n"+law(k)
    }
    if (first) {
      proved.add(k)
      return define(k,x)+"\n"+law(k)
    }
    const deps = new Map<string,Node>(), counts = new Map<string,number>()
    let budget = size(x)
    const tag = (n:Node) => n.label+show(n.params)
    function walk(n:Node) {
      if (n.label[0] != '"') { n.kids.forEach(walk); return }
      counts.set(n.label,1+(counts.get(n.label)??0))
      budget += cost.get(n.label)??10
      if (proved.has(n.label)) deps.set(tag(n),n)
    }
    walk(x)
    if (lifted.has(k)) {
      composed.add(k); proved.add(k)
      return raised(k,x)
    }
    const ps = targets.slice(0,6).includes(k) ? [] :
      [...deps.values()].filter(d=>k==j("Bindings.module_of_row") || composed.has(d.label) || budget>1500 && (cost.get(d.label)??10)>65)
    ps.sort((a,b)=>counts.get(a.label)!-counts.get(b.label)!)
    if (named(k)) proved.add(k)
    if (!ps.length) {
      cost.set(k,k.startsWith('"julia.Unicode.')?3000:budget)
      return define(k,x)+(named(k)?"\n"+law(k):"")
    }
    for (const d of ps) need(d.label,eqKey(d.label))
    cost.set(k,size(x)); composed.add(k); proved.add(k)
    function replace(n:Node,depth:number):Node {
      if (n.label[0] == '"') {
        const i = ps.indexOf(deps.get(tag(n))!)
        if (i>=0) return apply(node("#"+(depth+ps.length-i-1),["→",unit,n.t]),node("X.tuple0",unit))
      }
      return {...n,kids:n.kids.map(c=>replace(c,depth+(n.label=="lam"?1:0)))}
    }
    const opened = lams(ps.map(d=>["→",unit,d.t]),replace(x,0)), q = key(k), eq = eqKey(k)
    const p = params(k), open = "(body"+q+p+")"
    const closed = ps.reduce((t,d)=>"(app {A = (arr unitT "+typeCode(d.t)+")} "+t+" (lam (pop "+link(d)+")))",open)
    const rhs = (i:string) => "mean "+open+" tt "+ps.map(d=>"(λ _. "+refEq(d,i)+")").join(" ")
    const wrap = wrappers.get(k)
    const term = wrap ? "("+wrap+" ("+closed+") (λ i. "+rhs("i")+"))" : closed
    const prop = named(k) ? law(k).split("\n")[0] : "pub "+eq+" : "+bind(k)+"mean ("+q+p+") tt ≡ "+rhs("1")
    return ["-- "+un(k),"abbrev body"+q+" : "+bind(k)+"Term unitT "+typeCode(opened.t),
      "body"+q+p+" = "+body(opened),"abbrev pub "+q+" : "+bind(k)+"Term unitT "+typeCode(x.t),
      q+p+" = "+share(k,term),"",prop,eq+p+" = λ i. "+rhs("i"),""].join("\n")
  }
}

function headerFor() {
  return ["-- Term bodies from the standalone core.",header,"from std.Path use ◌≡◌, refl, ◌∙◌",
    "from terms.Term use Term, app, lam, pop, top, link, hold, force, delayT, arr, prod, natT, unitT, Ty, El, mean",
    "from terms.Small use boolT, refT, listT, optionT, sideT, orderT",
    "use own.Give as Give","use terms.Unions as Unions","use terms.Ground as Ground","use terms.Cells as Cells","use terms.Memo as Y","use own.Sift as G","use own.Another as H","use terms.Shapes as B","use terms.Local as L","use terms.Append as J","use terms.Names as N","use own.Events as E","use own.Imports as Imports","use terms.Map as M","use terms.Order as Order","use terms.Put as Put","use terms.First as F","use terms.Strings as T","use terms.Take as U",
    "use terms.Power as P","from terms.Index use index","use terms.Demand as D","use terms.Small as S","use own.Extra as X",imports(),
    "from std.List use [], ◌∷◌, ◌++◌","from std.Bool use false, true, ◌&&◌, ◌||◌",
    "from julia.Verbs use ◌>>=◌, ◌>>◌"].join("\n")
}

export function emitAll(save:(name:string,text:string)=>void) {
  const plan = ["First","First","First","First","Written","Perform","Intrinsic","Below","Settled","Move","Judge","View"]
  const goals = [...new Set([...targets,j("Meaning.view")])]
  const owner = new Map<string,string>(), groups = new Map<string,string[]>()
  recordTag(unit)
  for (const [i,goal] of goals.entries()) {
    let part=0, weight=0
    for (const k of reach([goal])) {
      if (owner.has(k)) continue
      if (weight>88000) { part++; weight=0 }
      const f = i<4 ? "First" : plan[i]+part
      owner.set(k,f)
      weight += raw.get(k)!.length
      if (!groups.has(f)) groups.set(f,[])
      groups.get(f)!.push(k)
    }
  }
  const emit = composer()
  for (const [f,keys] of groups) {
    const deps = new Map<string,Set<string>>()
    function need(k:string,s:string) {
      const file = owner.get(k)!
      if (file == f) return
      if (!deps.has(file)) deps.set(file,new Set())
      deps.get(file)!.add(s)
    }
    const lines = keys.map(k => {
      // A delayed branch can refer to a definition one level further
      // down the source call graph. Import the links in the actual term.
      function links(x:Node){
        if(x.label.startsWith('"'))need(x.label,key(x.label))
        else x.kids.forEach(links)
      }
      const t=simplify(compile(k))
      links(t)
      return emit(k,t,f=="First",need)
    })
    const uses = [...deps].map(([m,names])=>"from own."+m+" use "+[...names].join(", "))
    save(f,clean([headerFor(),...uses,"",...lines].join("\n")))
  }
  const step = j("Step.move"), judge = j("Choice.ours")
  save("Whole",clean([headerFor(),
    "from own."+owner.get(step)+" use qStep_move, eqStep_move",
    "from own."+owner.get(judge)+" use qChoice_ours, eqChoice_ours",
    "from julia.Step use move","from julia.Choice use ours","",
    "abbrev pub whole : Term unitT "+typeCode(after(signature(step).type)),
    "whole = app {A = "+typeCode(signature(judge).type)+"} (link qStep_move) (link qChoice_ours)","",
    "pub eqWhole : mean whole tt ≡ move ours",
    "eqWhole = λ i. (eqStep_move i) (eqChoice_ours i)"].join("\n")))
}
