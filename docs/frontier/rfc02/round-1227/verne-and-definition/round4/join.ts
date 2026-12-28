// Emit one equality per file between the exported session and the
// actual CLI on exact bytes. No output witness or prior execution.
import {readFileSync,writeFileSync,cpSync,appendFileSync} from "node:fs"
import {resolve} from "node:path"
const [work] = process.argv.slice(2).map(x=>resolve(x))
const read=(file:string)=>readFileSync(work+"/"+file,"utf8")
const conf=JSON.parse(read("antt-project.json"))
conf.mounts.many=work+"/many"
conf.mounts.julia=work+"/many/julia"
writeFileSync(work+"/antt-project.json",JSON.stringify(conf)+"\n")
cpSync(import.meta.dir+"/Bridge.antt",work+"/src/Bridge.antt")
const ids=read("selected.tsv").trim().split("\n").map(l=>l.split("\t")[0])
const mods=["Bridge"]
const chunks=process.argv[3]==="--vectors"?0:Math.ceil(ids.length/4)
for(let i=0;i<chunks;i++){
    // Balance the size of checks by taking cases in turn.
    const group=ids.filter((_,j)=>j%chunks===i)
    const name="Batch"+i
    const src=`from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from std.Path use refl
from own.Bridge use Agrees
`+group.map(id=>"use many."+id+" as "+id+"\n").join("")+group.map(id=>{
        const list=(f:string)=>"[ "+[...readFileSync(work+"/"+f)].join(", ")+" ]"
        return `
abbrev pub text${id} : List ℕ
text${id} = ${list(id+".jl")}

pub whole${id} : Agrees ${id}.session text${id}
unfolding own.Target.RUN
whole${id} = (refl, refl)
`
    }).join("")
    writeFileSync(work+"/src/"+name+".antt",src)
    mods.push(name)
    console.log(name,group.join(" "))
}
appendFileSync(work+"/src/Lib.antt",mods.map(x=>"pub mod "+x+"\n").join(""))
if(ids.includes("D0534")){
    const vectors=readFileSync(import.meta.dir+"/vectors.jl")
    writeFileSync(work+"/src/Vectors.antt",`from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
abbrev pub code : List ℕ
code = [ ${[...vectors].join(", ")} ]
`)
    const open=["Find","Packed","AnyLength","Prompt","Both"]
    for(const mod of open)cpSync(import.meta.dir+"/"+mod+".antt",work+"/src/"+mod+".antt")
    appendFileSync(work+"/src/Lib.antt",["Vectors",...open].map(x=>"pub mod "+x+"\n").join(""))
}
