// Stage the corrected definition, the unmodified images, and each
// image's cautious method selector. We need no archived verdict code.
import {cpSync, mkdirSync, readFileSync, writeFileSync} from "node:fs"
import {resolve} from "node:path"
const [yard,folder]=process.argv.slice(2).map(x=>resolve(x))
const read=(p:string)=>readFileSync(p,"utf8")
const put=(p:string,s:string)=>writeFileSync(folder+"/"+p,s)
const lib=resolve(process.env.RATTLE??process.env.HOME+"/src/crutcher/rattle")
const mounts:Record<string,string>={std:lib+"/antt/lib",native:lib+"/antt/lib/native",text:lib+"/antt/lib/native-text",
    RattleIeee:lib+"/rattle/logic/semantics/ieee",RattleIntegers:lib+"/rattle/logic/semantics/integers"}
function project(name:string,dir:string){
    put(dir+"antt-project.json",JSON.stringify({name,mounts,"native-extensions":["nat","char","string"]})+"\n")
}
mkdirSync(folder+"/src",{recursive:true})
for(const key of ["definition","definition-repaired"])cpSync(yard+"/"+key,folder+"/julia/src",{recursive:true})
project("julia","julia/")
mounts.julia=folder+"/julia"
project("many","")
const cases=read(folder+"/../selected.tsv").trim().split("\n").map(l=>l.split("\t"))
const modules=["Source"]
cpSync(import.meta.dir+"/Source.antt",folder+"/src/Source.antt")
for(const [id,moves] of cases){
    const image=id+"Image"
    cpSync(yard+"/images/"+image+".antt",folder+"/src/"+image+".antt")
    const original=read(yard+"/images/Run"+id+".antt")
    const [chooser,rest]=original.split("-- ---- The host:")
    if(!rest || !chooser.includes("abbrev careful : Judge"))throw Error("unknown judge "+id)
    put("src/"+id+".antt",chooser.replace("abbrev careful : Judge","abbrev pub careful : Judge")
      .replace("from Prim.Native.Nat use","from many.Source use run\nfrom Prim.Native.Nat use")+
      "abbrev pub session : Option (List ℕ)\nsession = run careful "+moves+" image calls\n")
    modules.push(image,id)
}
put("src/Lib.antt",modules.map(n=>"pub mod "+n+"\n").join(""))
