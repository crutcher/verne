// Read the checked projections back from AnTT. Both readers must produce
// the same constructor tree. Intern the two trees in a common table, so
// equality compares children exactly and ignores the names of shared nodes.
import {resolve} from "node:path"
import {existsSync} from "node:fs"
import {openGraphs} from "./offer"
import {Graph} from "../one-evaluator/graph"
import {derive} from "./derive"
import {graphs,wrap} from "./graphs"
import {antt,index,read,write} from "./stage"

const dir=resolve(process.argv[2])
await derive(dir)
function projection(file:string,name:string,path:string){
    const term=antt(dir,"nf","--shared","--whole","src/"+file+".antt",name)
    write(dir+"/"+path,term+"\n")
}
function compare(a:string,b:string){
    const pool=new Graph()
    if(pool.codeId(dir+"/"+a)!==pool.codeId(dir+"/"+b))
        throw Error(a+" disagrees with "+b)
    console.log(a,"matches",b,"on",pool.code.length,"shared instructions")
}
projection("Quoted","wholeCode","term.nf")
compare("whole.core","term.nf")
projection("Guard","step","step.nf")
write(dir+"/graphs/step.core",wrap(read(dir+"/whole.core")))
compare("graphs/step.core","step.nf")
projection("Landings","inputs","inputs.nf")
graphs(dir)
openGraphs(dir,existsSync(process.env.SOURCE+"/crates/verne/eval/src/arrays.rt"))
index(dir)
antt(dir,"check","--no-cache","src")
console.log(read(dir+"/check.log").trim().split("\n").at(-1))
