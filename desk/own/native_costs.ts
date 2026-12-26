// Charge each law once to the operation that introduced it. Some
// operations use several wrappers or a stronger law in a later stage.
import {natives} from "../../docs/frontier/rfc02/one-evaluator/graph"
import {readFileSync,writeFileSync} from "node:fs"
const folder="desk/out/"
function read(name:string) {
  return readFileSync(folder+name+".tsv","utf8").trimEnd().split("\n").slice(1).map(row=>row.split("\t"))
}
const stages=read("STAGES")
const calls=read("CALLS"),long=read("CALLS_LONG")
const groups:Record<string,string>={
  atIndex:"nth",atKey:"get",firstInOp:"signature",textEq:"same",
  fullPrefix:"take cut",ownName:"namesonly",noRemovals:"events",
  typeEq:"typesonly marks args varargs",valEq:"values",appendOp:"join standard",
  containsOp:"contains",alikeOp:"alike",membersOp:"shapes",otherMethod:"another kinds",
  shortlist:"sift table",lengthOp:"lengths",givenOp:"cells",usedOp:"used",
  exportedOp:"exports",sideOp:"orderkey",putOp:"putmap",freeOp:"free ground",
  unionOp:"union",giveOp:"give",
}
const sum=(rows:string[][],i:number)=>rows.reduce((a,x)=>a+Number(x[i]),0)
function totals(table:string[][],name:string) {
  const selected=table.filter(r=>r[2]===name)
  if(!selected.length)throw Error(name)
  return [sum(selected,3),sum(selected,4)]
}
const rows=[["opcode","native","stages","local_law","invariants_and_measures","lines","calls","answers","long_calls","long_answers"]]
const seen=new Set<string>()
for(const [i,name] of natives.entries()){
  const laws=groups[name].split(" ").map(stage=>{
    const row=stages.find(row=>row[0]===stage)
    if(!row||seen.has(stage))throw Error(stage)
    seen.add(stage)
    return row
  })
  const a=sum(laws,6),b=sum(laws,7)
  rows.push([i,name,groups[name],a,b,a+b,...totals(calls,name),...totals(long,name)].map(String))
}
writeFileSync(folder+"NATIVES.tsv",rows.map(row=>row.join("\t")+"\n").join(""))
