// Emit complete functions. Keep the first unsupported operation in
// the inventory for every rejected row.
import {lot,inventory} from "./inventory"
import {installReads,reader} from "./reads"
import {selection,stringStop} from "./generic"
import {dispatch,dispatchProof} from "./dispatch"
import {data,effect,install,workers} from "./effects"
import {writeFileSync} from "node:fs"
import {root,primitives,read,eq,rows} from "./source"
import {use,path,constructors,modules,measures,definitionOf,enumeration,record,extensions,functions,each,lower,val,own} from "./lower"
import {arithmetic,withType,floatSizes,floatValue} from "./arithmetic"

const blocks:string[]=[]
const generated=new Map<string,string>()
const problems=new Map<string,string>()
blocks.push(enumeration("Floats","Size"),enumeration("Prim.Native.Nat","Ordering",["lt","eq","gt"]))
blocks.push(record("Layout","Layout"))
for(const n of ["before","here","after"]) constructors.set(n,{type:"Side",code:"Side::"+n[0].toUpperCase()+n.slice(1)})
constructors.set("bottom",{type:"Ty",code:"Ty::Bottom"})
extensions.push((x,env,want)=>{
  const [a,b]=x.args
  if((x.op==="written_ty"||x.op==="written_val")&&a.op==="[]"&&b.op==="[]"){
    const arg=lower(x.args[2],env)
    return val("{ let mut out = Vec::new(); "+x.op.replace("written","write")+"(&[], &mut Vec::new(), &mut out, "+arg.code+"); out }","Vec<Nat>")
  }
  if(x.op==="named")return val("Ty::Named("+own(lower(a,env,"u64"))+", "+own(lower(b,env))+")","Ty")
  if(x.op==="struct"&&b.op==="empty")return val("Val::Struct("+own(lower(a,env))+", Vec::new())","Val")
  if(x.op==="bits")return val("Val::Bits("+own(lower(a,env))+", "+own(lower(b,env))+")","Val")
  if(x.op==="undefined_reference")return lower(eq(rows("Rows",x.op)[0].rhs),env,want)
  if(x.op.startsWith("K."))return lower(eq(rows("Known",x.op.slice(2))[0].rhs),env,want)
  if(!x.args.length&&/^[A-Z]/.test(x.op)){
    const hit=rows("Known",x.op)[0]
    if(hit)return lower(eq(hit.rhs),env,want)
  }
})
function attempt(k:string,run:()=>string){
  try {
    const code=run()
    blocks.push("/// "+k+"\n"+code)
    generated.set(k,code)
  } catch(e) {
    if(!(e instanceof Error)||e.constructor!==Error)throw e
    problems.set(k,e.message)
  }
}
function pure(mod:string,fn:string) {
  const key=path(mod)+"."+fn
  if(mod==="std.Bool")return attempt(key,()=>selection(mod,fn))
  if(mod==="Rows"&&["not_yet","undefined_behavior","can't_happen"].includes(fn))return attempt(key,()=>stringStop(mod,fn))
  attempt(key,()=>definitionOf(mod,fn))
  if(problems.has(key))functions.delete(fn)
}
install()
installReads()
blocks.push(definitionOf("Lists","same",{name:"bytes_same",types:["Vec<u8>","Vec<u8>","bool"]}))
// Helpers in dependency order. The source reader does not resolve imports.
for(const [mod,list] of Object.entries({
  Bits:"xor negative minus size_of lifted with_sign sdiv srem widened ones low_zeros high_zeros swapped",
  Floats:"width", Lists:"same", Maps:"side_nat",
  Types:"kind_of typeof alike same_val same_ty pack copies given",
  TypeRows:"all_are of_tuple module_text", Intrinsics:"as_bits",
  Rows:"int bool unit svec undefined_behavior", Known:"eqtable_pop Int32", Memory:"FIRST",
  Choice:"among",Bytes:"shifted",Layout:"up_to aligned natural_align all_plain widest any_pointers placed",
  Runtime:"how_many", Outside:"same_datum same_data same_request",
  "RattleIeee.Arithmetic":"root_below","native.Compare":"is_eq",
})) for(const fn of list.split(" ").filter(Boolean))pure(mod,fn)

pure("Bindings","restriction_row")
// Module numbers already fit in a Val::Def. Preserve the byte
// representation of a name taken from the module table.
blocks.push(definitionOf("Globals","module_name",{name:"globals_module_name",types:["Defs","u64","Vec<u8>"]}))
functions.set("module_name",functions.get("globals_module_name")!)
blocks.push(each("Types","typeof","Val","Ty"),each("State","typ","Ty","Val"))
pure("Rows","tuple_of")
pure("TypeRows","tuple_row")
pure("Tasks","number_in")
for(const fn of ["started","thread_row","finalizing","generating"])attempt("julia.Tasks."+fn,()=>reader(fn))
for(const k of lot) {
  if(generated.has(k)||problems.has(k))continue
  const [pkg,mod,fn]=k.split(".")
  pure(pkg==="julia"?mod:pkg+"."+mod,fn)
}
blocks.push(data("Calls","Next"),data("Outside","Asked"))
const all=primitives()
for(const r of all){
  if(["Bits","Floats"].includes(r.mod))attempt(r.name,()=>arithmetic(r))
  else attempt(r.name,()=>effect(r))
}
for(const r of all){
  if(r.mod==="Floats"&&generated.has(r.name)){
    for(const [t,z] of floatSizes())attempt(r.name+"_"+z,()=>floatValue(r,t,z))
  }
  if(r.mod==="Bits"&&r.fn!=="convert"&&generated.has(r.name))attempt("on_"+r.name,()=>withType(r))
}
inventory(all,generated,problems)
workers.sort((a,b)=>Number(!!b.reads)-Number(!!a.reads))
writeFileSync(root+"/proofs/Dispatch.antt",dispatchProof())
blocks.push(dispatch())
const imports=[...modules].sort().map(k=>"ghost { use "+path(k)+" as "+use(k)+" };").join("\n")
const header=`//! Generated from the Julia equations by tools/generate.ts.

use core::marker::Model;
use nat::Nat;
use transcribe::data::{Cell, Place, Ref, Ty, Val};
use transcribe::state::{Datum, Defs, Frame, Request, State, Stop, Task};
use transcribe::maps::same_ref;
use crate::reads::{cell, hidden, task_field, width, at};
use transcribe::copy::{copy_cells, copy_ref, copy_ty, copy_val};
use transcribe::memory::Got;
use transcribe::names::Foreign;
use crate::requests::request_number;
use transcribe::maps::Side;
use transcribe::written::{write_val, write_ty};
use crate::lists::{cons, numbers, count, maybe_type, type_list, text, joined};
use crate::natural::{left, low, right, logarithm, maximum, minimum, minus, modulo, power_two, quotient};

${imports}`
writeFileSync(root+"/src/rows.rt",[header,...blocks].join("\n\n")+"\n")
const inv=read(root+"/tools/invariants.in")
writeFileSync(root+"/proofs/Invariants.antt",inv+"\n"+measures.join("\n\n")+"\n")
console.log(workers.length,"jobs")
