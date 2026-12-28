// The comparison must not turn a worker's contract into its own test.
// Start with the public job name and its input types. Read the primitive
// table directly. These conventions only cover the jobs in this experiment.
import {definition,read} from "./source"

const table=new Map<string,{kind:string,group:string}>()
for(const line of read(definition+"/table.tsv").trimEnd().split("\n").slice(1)){
  const fields=line.split("\t")
  if(fields[10]!=="-")table.set(fields[0],{kind:fields[1],group:fields[10]})
}
const selectors=new Map<string,string>()
for(const module of ["Bits","Floats"]){
  const src=read(definition+"/src/"+module+".antt")
  for(const [,fn,name] of src.matchAll(/^(\w+) (\w+) = some\b/gm)){
    if(table.get(name)?.group===module)selectors.set(name,"j"+module.toLowerCase()+"."+fn)
  }
}
const floats:Record<string,string>={half:"jknown.Float16",single:"jknown.Float32",double:"jknown.Float64"}
function list(values:string[],tail="[]"):string{
  return values.reduceRight((xs,x)=>"("+x+" ∷ "+xs+")",tail)
}
const perform=(call:string)=>"jverbs.perform me ("+call+") s"

export function reference(job:string,types:string[],args:string[]):string{
  const size=job.match(/_(half|single|double)$/)?.[1]
  const name=job==="type_of"?"typeof":job.replace(/^on_/,"").replace(/_(half|single|double)$/,"")
  const row=table.get(name)
  if(!row)throw Error("no primitive for "+job)
  const key="jnames."+name
  const intrinsic=(xs:string)=>perform("jintrinsics.intrinsic "+key+" judge "+xs)
  const bits=(t:string,n:string)=>"(jstate.bits "+t+" "+n+")"
  if(job.startsWith("on_")){
    // The examples give both operands the same declared primitive type.
    // Exercise Julia's outer checks even when the proof starts at on_two.
    return intrinsic(list(args.slice(1).map(n=>bits(args[0],n))))
  }
  if(size){
    const t=floats[size]
    if(args.length===1)return intrinsic(list([bits(t,args[0])]))
    return perform("jintrinsics.on_two_floats "+key+" "+t+" "+args.join(" "))
  }
  if(row.group==="Bits"||row.group==="Floats"){
    const selector=selectors.get(name)
    if(!selector)throw Error("missing numeric selector "+name)
    const actual=args.join(" ")
    const apply="(λ f. f "+actual+")"
    const body=selector==="jbits.checked_quotient"?
      "(λ i. cond (jbits.fits_checked i "+actual+") (jlists.if_some (jbits.quotient i) "+apply+") None)":apply
    return "jlists.if_some ("+selector+" "+key+") "+body
  }
  if(row.group==="Memory")return perform("jmemory.peek (jstate.entry "+key+") "+args.join(" "))
  if(name==="have_fma")return intrinsic(list(["(jstate.typ (jstate.named "+args[0]+" (jtypes.pack_cells "+args[1]+")))"]))

  // Rebuild the caller context from the prefix, then reconstruct values
  // from their leaves. A vector of values is the rest of the argument list.
  let i=0
  function take(t:string){
    if(types[i]!==t)throw Error("expected "+t+" at "+job+" input "+i)
    return args[i++]
  }
  let call:string
  if(row.group==="Outside"){
    call="joutside.outside "+key+" judge w "+take("Ty")
  }else if(row.group==="Runtime"){
    call="jruntime.runtime "+key+" judge w "+take("Ty")
  }else if(row.kind==="intrinsic"){
    call="jintrinsics.intrinsic "+key+" judge"
  }else{
    const fields:string[]=[]
    if(types[i]==="Ref")fields.push("me = "+take("Ref"))
    if(types[i]==="Option<Ref>")fields.push("chosen = "+take("Option<Ref>"))
    if(types[i]==="Nat")fields.push((name==="jl_threadid"?"thread":"world")+" = "+take("Nat"))
    const h=fields.length?"(record h { "+fields.join("; ")+" })":"h"
    call="jcalls."+row.kind+" "+key+" "+h
    if(row.kind==="foreign")call+=" "+take("Ty")
  }
  const values:string[]=[]
  let tail="[]"
  while(i<types.length){
    if(types[i]==="Vec<Val>"){tail=take("Vec<Val>");break}
    if(types[i]==="Val")values.push(take("Val"))
    else if(types[i]==="Vec<u8>")values.push("(jstate.sym "+take("Vec<u8>")+")")
    else{
      const t=take("Ty")
      if(types[i]==="Nat")values.push(bits(t,take("Nat")))
      else if(types[i]==="Place")values.push("(jstate.ptr "+t+" "+take("Place")+" "+take("u64")+")")
      else if(types[i]==="Ref")values.push("(jstate.ref "+t+" "+take("Ref")+")")
      else values.push("(jstate.def "+t+" "+take("u64")+")")
    }
  }
  if(i!==args.length)throw Error("unused arguments to "+job)
  return perform(call+" "+list(values,tail))
}
