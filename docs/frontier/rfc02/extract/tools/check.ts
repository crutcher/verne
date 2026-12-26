// Compare the executable entry to the existing evaluator. Feed the
// evaluator closed table calls, without importing the Rattle models.
import "./generate"
import {reference} from "./reference"
import "./bench"
import {build,benchmark} from "./build"
import {imports,sample} from "./sample"
import {mkdirSync,writeFileSync,openSync,closeSync} from "node:fs"
import {join} from "node:path"
import {workers,type Worker} from "./effects"
import {root,definition,read} from "./source"
import {project,antt,evaluator} from "../../evaluator/find"
import {pack} from "../../evaluator/pack"
import {evaluate} from "../../evaluator/evaluate"
import {parse,type Value} from "../../evaluator/answer"

if(!process.env.EVAL_WORK)throw Error("Set EVAL_WORK to a scratch directory")
const work=join(process.env.EVAL_WORK,"extract-check")
mkdirSync(work+"/src",{recursive:true})
const lines:string[]=[],calls:string[]=[],types:string[]=[],labels:string[]=[]
let seed=20261226
function random(n:number){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(n*seed/2**32)}
type Pair=[string,string] // Rattle and AnTT
function input(t:string,j:number,k:number,worker:Worker):Pair{
  const n=random(159),f=worker.row.fn
  if(worker.row.name==="jl_value_ptr"&&j===1&&k===0)return ["Ty::Named(28, Vec::new())","(jstate.named 28 jstate.empty)"]
  if(worker.reads&&t==="Ty"&&(worker.row.mod==="Intrinsics"||k%2===0))return ["Ty::Named(0, Vec::new())","(jstate.named 0 jstate.empty)"]
  if(worker.reads&&t==="Ref"&&(k<Math.min(worker.inputs.length,2)||worker.row.name==="jl_is_task_started"&&j>0&&k===2))return ["Ref::Start(7)","(jstate.start 7)"]
  const bits:Pair=["Val::Bits(Ty::Bottom, Nat::from_u64("+n+"))","(jstate.bits jstate.bottom "+n+")"]
  if(t==="u64"&&worker.row.name.startsWith("jl_module_")&&k===0)return ["0","0"]
  if(t==="Val"&&worker.row.name==="jl_bpart_get_restriction_value"&&k%2){
    return ["Val::Struct(Ty::Bottom, cons(Some("+bits[0]+"), Vec::new()))",
      "(jstate.struct jstate.bottom (jstate.more "+bits[1]+" jstate.empty))"]
  }
  if(t==="Val"&&worker.row.name==="type_of"&&k>0){
    if(k===1)return ["Val::Typ(Ty::Bottom)","(jstate.typ jstate.bottom)"]
    if(k===2)return ['Val::Sym(b"ab".to_vec())','(jstate.sym (bytes "ab"))']
    return ["Val::Typ(Ty::Named(4, Vec::new()))","(jstate.typ (jstate.named 4 jstate.empty))"]
  }
  switch(t){
    case "Nat":{
      let m=BigInt(n)
      if(!worker.result.startsWith("Got")){
        const width=[8,16,64,127][k]
        // The conversion tables take the destination width first.
        if(f==="convert"){
          const small=[8n,8n,32n,64n][k],large=[16n,64n,64n,127n][k]
          const narrow=worker.row.name==="trunc_int"
          const value=narrow?[511n,256n,(1n<<32n)+3n,(1n<<109n)+BigInt(n)][k]:
            [255n,7n,1n<<31n,(1n<<64n)-BigInt(n+1)][k]
          m=[narrow?small:large,narrow?large:small,value][j]
        }
        else if(j===0)m=BigInt(width)
        else if(f==="shift"&&j===2)m=BigInt([2,16,4,132][k])
        else if(k===0)m=BigInt(j===1?128:255)
        else if(k===1&&j===2)m=0n
        else m=((1n<<BigInt(width))-BigInt(n+1))&((1n<<BigInt(width))-1n)
      }
      if(worker.row.name==="jl_set_task_threadpoolid")m=[0n,1n,2n,255n][k]
      if(worker.row.mod==="Intrinsics")m=BigInt(j===1?[128,7,254,n][k]:[255,0,3,n][k])
      if(worker.row.mod==="Intrinsics"&&worker.origin?.includes("float")){
        const w=worker.row.name.endsWith("_half")?16n:worker.row.name.endsWith("_single")?32n:64n
        m=BigInt(4*n+k)+(BigInt((k>>j)&1)<<(w-1n))
      }
      return ["Nat::from_u128("+m+")",String(m)]
    }
    case "Size":{
      const name=["half","single","double","double"][k]
      return ["Size::"+name,"jfloats."+name]
    }
    case "Ty":return ["Ty::Named("+n+", Vec::new())","(jstate.named "+n+" jstate.empty)"]
    case "Ref":return ["Ref::Start("+n+")","(jstate.start "+n+")"]
    case "Option<Ref>":return k%2?["Some(Ref::Start("+n+"))","(Some (jstate.start "+n+"))"]:["None","None"]
    case "Option<(Request, Datum)>":{
      if(k===0)return ["None","None"]
      const q=worker.row.rhs.match(/bytes "([a-z_]+)"/)?.[1]
      const [r,s]=k===1?["Request::Event","jstate.event"]:q?
        ['Request::System(b"'+q+'".to_vec(), Vec::new())','(jstate.system (bytes "'+q+'") [])']:["Request::Clock","jstate.clock"]
      return k===3?["Some(("+r+", Datum::Bytes(Vec::new())))","(Some ("+s+", jstate.bytes []))"]:
        ["Some(("+r+", Datum::Number("+n+")))","(Some ("+s+", jstate.number "+n+"))"]
    }
    case "Vec<Cell>":return k%2?["cons(Some("+bits[0]+"), Vec::new())","(Some "+bits[1]+" ∷ [])"]:["Vec::new()","[]"]
    case "u64":if(worker.row.name==="have_fma"&&k===0)return ["24","24"]
      return [String(n),String(n)]
    case "Vec<u8>":{
      const s=["","ab","sse2","avx"][k]
      return ['b"'+s+'".to_vec()', '(bytes "'+s+'")']
    }
    case "Val":return bits
    case "Vec<Val>":
      if(k===2)return ["cons(Val::Typ(Ty::Bottom), cons("+bits[0]+", Vec::new()))",
        "(jstate.typ jstate.bottom ∷ "+bits[1]+" ∷ [])"]
      return k%2?["cons("+bits[0]+", Vec::new())","("+bits[1]+" ∷ [])"]:["Vec::new()","[]"]
    default:throw Error(t)
  }
}
const results:Record<string,string>={
  Nat:"Option ℕ",bool:"Option Bool","(Nat, bool)":"Option (ℕ × Bool)","Option<Nat>":"Option (Option ℕ)",
  "Got<Nat>":"jverbs.Got ℕ","Got<Next>":"jverbs.Got jcalls.Next","Got<Val>":"jverbs.Got jstate.Val","Got<Asked>":"jverbs.Got joutside.Asked",
}
let states=0
function example(key:string,type:string,call:string,line:string){
  const effect=call.startsWith("jverbs.perform ")
  labels.push(key)
  calls.push(call)
  types.push("("+type+(effect?" × jstate.State":"")+")")
  if(effect){
    states++
    line='crate::tag("pair"); '+line+' crate::state(heap);'
  }
  lines.push('    { crate::tag("case"); '+line+' }')
}
const trials=4
for(const worker of workers){
  const {inputs,row,result}=worker
  for(let k=0;k<trials;k++){
    const args=inputs.map(({type},i)=>input(type,i,k,worker))
    const call=reference(row.name,inputs.map(p=>p.type),args.map(x=>x[1]))
    const line="show(run(Job::"+row.name+"("+args.map(x=>x[0]).join(", ")+"), heap));"
    example(row.name+" "+k,results[result],call,line)
  }
}
const jobs=lines.length
for(const examples of [lines,calls]){
  const i=examples.findIndex((x,k)=>examples.indexOf(x)!==k)
  if(i!==-1)throw Error("duplicate primitive example "+labels[i])
}
sample(example)
const seen=new Set(labels.slice(jobs).flatMap(s=>s.match(/\w+/g)??[]))
for(const row of read(root+"/lot.tsv").trim().split("\n").slice(1)){
  const [name,,pass]=row.split("\t")
  if(pass!=="no"&&!seen.has(name.split(".").at(-1)))throw Error("no sample for "+name)
}
const names:string[]=[],batches:string[]=[]
for(let i=0;i<lines.length;i+=16){
  const n="batch_"+i
  batches.push("#[unconfined]\nfn "+n+"(heap: &State) {\n"+lines.slice(i,i+16).join("\n")+"\n}")
  names.push("    "+n+"(&heap);")
}
writeFileSync(root+"/check/src/cases.rt",`//! Generated by tools/check.ts with seed 20261226.
use crate::{num, show};
use extract::rows;
use extract::rows::{run, Job, Size};
use extract::lists::cons;
use nat::Nat;
use transcribe::data::{Ref, Ty, Val};
use transcribe::state::{Datum, Request, State};

${batches.join("\n\n")}

#[unconfined]
pub fn all() {
    let heap = crate::example();
${names.join("\n")}
}
`)
if(process.argv.includes("--emit"))process.exit(0)
build()

const header=`from Prim.Native.Nat use ℕ
from std.List use [], ◌∷◌
from std.Bool use Bool, cond
from std.Option use Option, none as None, some as Some
from text.TextBytes use bytes
use julia.Known as jknown
use julia.Bits as jbits
use julia.Intrinsics as jintrinsics
use julia.Floats as jfloats
use julia.Names as jnames
use julia.Lists as jlists
use julia.Memory as jmemory
use julia.Runtime as jruntime
use julia.Outside as joutside
use julia.Calls as jcalls
use julia.Verbs as jverbs
use julia.Rows as jrows
use julia.State as jstate
${imports}

abbrev pub judge : jrows.Judge
judge = record { sub = λ _ _ _. jrows.holds; choose = λ _ _ _. jrows.nobody; fit = λ _ _ _. jrows.nobody }
abbrev pub w : ℕ
w = 1
abbrev pub me : jstate.Ref
me = jstate.start 0
abbrev pub s : jstate.State
s = record { heap = (jstate.start 7, record { type = jstate.bottom; at = None; bytes = 32;
      cells = Some (jstate.bits jstate.bottom 1) ∷ None ∷ Some (jstate.bits jstate.bottom 23) ∷ Some (jstate.bits jstate.bottom 61) ∷ [] }) ∷ [];
    makers = []; numbers = []; serial = 0; sites = []; room = 0; tasks = []; threads = []; over = None;
    defs = record { types = record { name = []; home = 0; params = []; super = None; fields = []; types = []; consts = []; atomics = [];
        kind = jstate.primitive 8; builtin = None } ∷ []; modules = (bytes "Core", 9) ∷ []; events = [] } }
abbrev pub h : jcalls.Here
h = record { judge = judge; me = me; thread = 0; world = w; answer = None; chosen = None;
    task = record { stack = []; doing = jstate.statement; caught = [] } }
`
writeFileSync(work+"/antt-project.json",project("oracle",{julia:definition}))
writeFileSync(work+"/src/Lib.antt","pub mod Cases\n")
writeFileSync(work+"/src/Cases.antt",header+"\nabbrev pub all : "+types.join(" × ")+"\nall = (\n    "+calls.join(",\n    ")+"\n  )\n")
const out=openSync(work+"/core","w")
const printed=Bun.spawnSync([antt(),"print","-j","2","--process-memory","4GiB","--standalone","src/Cases.antt","all"],{cwd:work,stdout:out})
closeSync(out)
if(!printed.success){
  const why=Bun.spawnSync([antt(),"check","-j","2","--process-memory","4GiB","src"],{cwd:work})
  throw Error((why.stderr.toString()+why.stdout.toString()+printed.stderr.toString()).slice(0,700))
}
pack(work+"/core","oracle.Cases.all",work+"/data")
const {wire}=evaluate(evaluator(),[work+"/data","--plain"],120)
const expected=parse(wire,JSON.parse(read(work+"/data.json")).ctors)
if(typeof expected==="string"||expected.args.length!==lines.length)throw Error("batch shape")
function show(t:Value):string {
  if(typeof t==="string")return t
  const tag=t.ctor.split(".").at(-1)!
  const names:Record<string,string>={"[]":"nil","◌∷◌":"cons","#record:0,1":"pair"}
  return [names[tag]??(tag.startsWith("#record:")?"record":tag),...t.args.map(show)].join(" ")
}
const bin=Bun.spawnSync(["bazel-bin/docs/frontier/rfc02/extract/check/check"])
if(!bin.success)throw Error("Rattle check ended with "+bin.exitCode)
const got=bin.stdout.toString().trimEnd().split(/^case\n/m)
if(got.shift()!==""||got.length!==lines.length)throw Error("output shape")
for(const [i,x] of expected.args.entries()){
  const want=show(x),actual=got[i].trim().replaceAll("\n"," ")
  if(actual!==want)throw Error(labels[i]+" expected "+want+" got "+actual)
}
console.log(jobs,"results agree across",workers.length,"jobs plus",got.length-jobs,"sample and trial results")
console.log(states,"returned states agree")
benchmark()
