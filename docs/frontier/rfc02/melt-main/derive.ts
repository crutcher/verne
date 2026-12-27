// Rerun from the staged standalone move. All generated modules are local
// to the scratch project and have to be named in its library index.
import {resolve} from "node:path"
import {index,read,write} from "./stage"
import {quoteAll} from "./front"
import {model} from "./model"
import {operators} from "./operators"
import {bodies} from "./bodies"
import {matrices} from "./matrices"
import {codec} from "./codec"
import {tabulate} from "./tabulate"
import type {Node} from "../one-evaluator/gen/quote"

export async function derive(dir:string){
    const program=await quoteAll(dir,resolve(import.meta.dir,"../one-evaluator/gen"))
    const m=await model(dir)
    m.shapes()
    codec(m)
    const labels=new Set<string>()
    function walk(n:Node){labels.add(n.label);n.kids.forEach(walk)}
    for(const n of program.terms.values())walk(n)
    const schemes=operators(m,labels)
    for(const f of ["Guard","WholeHit","Landings","Regressions","Instructions","TabulatePrim","Tabulate"]){
        const name=f+".antt"
        write(dir+"/src/"+name,read(import.meta.dir+"/"+name)+(f==="Tabulate"?tabulate(m.core):""))
    }
    matrices(m,program.history)
    bodies(m,program.terms,schemes)
    index(dir)
}
if(import.meta.main)await derive(resolve(process.argv[2]))
