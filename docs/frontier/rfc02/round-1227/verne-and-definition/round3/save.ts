// Retain only complete readbacks. The large normal forms stay in scratch.
import {readFileSync} from "node:fs"
const trees=JSON.parse(readFileSync("trees.json","utf8"))
function complete(t:any):boolean {return !!t.val||!!t.test&&complete(t[0])&&complete(t[1])}
for(const [id,j] of Object.entries<any>(trees)){
    if(!complete(j.tree))delete trees[id]
    else if(id==="D0750"){
        const tag=readFileSync("src/Cases.antt","utf8").match(/^UnitRange′ = (\d+)/m)?.[1]
        if(!tag)throw Error("missing UnitRange")
        const set=(x:any)=>{if(x.val)x.range=tag;else {set(x[0]);set(x[1])}}
        set(j.tree)
    }
}
console.log("{\n"+Object.entries(trees).map(([k,v])=>" "+JSON.stringify(k)+": "+JSON.stringify(v)).join(",\n")+"\n}")
