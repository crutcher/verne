// Reify each source definition at machine type codes. The matrix descriptions
// also record which constructor supplies each free variable of a branch.
import {writeFileSync} from "node:fs"
import {emitAll} from "./emit"
import {matrices} from "./history"
import {tab} from "./alphabet"
import {mods} from "./types"
const bodies:string[]=[]
emitAll((name,src)=>{bodies.push(name);writeFileSync("src/"+name+".antt",src)})
writeFileSync("work/generated.json",JSON.stringify({matrices:[...matrices],tab:[...tab],mods:[...mods],bodies}))
console.log(bodies.length,"modules",matrices.size,"pattern matches",tab.size,"tags")
