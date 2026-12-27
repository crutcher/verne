// Retain only complete readbacks. The large normal forms stay in scratch.
import {readFileSync} from "node:fs"
const trees=JSON.parse(readFileSync("trees.json","utf8"))
function complete(t:any):boolean {return !!t.val||!!t.test&&complete(t[0])&&complete(t[1])}
for(const [id,j] of Object.entries<any>(trees)){
    if(!complete(j.tree))delete trees[id]
}
console.log("{\n"+Object.entries(trees).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>" "+JSON.stringify(k)+": "+JSON.stringify(v)).join(",\n")+"\n}")
