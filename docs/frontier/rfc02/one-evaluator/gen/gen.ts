import {save,snapshot,prefix} from "./laws"
import {types,ordinary,introductions,effect,extraTypes,imports,foreign} from "./data"
import {j,tail,head,data,str} from "./core"
import {tab,stem} from "./alphabet"
import {fold,recursiveFold} from "./folds"
import {matrix} from "./match"
import {matrices} from "./history"
import {copyFileSync,readFileSync,writeFileSync} from "node:fs"
import {encode} from "./encode"
types()
encode()
introductions()
const sub = Bun.spawnSync(["bun",import.meta.dir+"/effects.ts","own.Data","src/Effects.antt"],{stderr:"inherit"})
if(!sub.success)throw Error("Could not generate the effects")
const hs = extraTypes + imports("Data",ordinary.map(d=>"t"+stem(d)))+"from own.Effects use tVerbs_Do\n"
const group:string[]=[]
for(let i=0;i<matrices.size;i+=4){
  const n="Matrix"+i
  group.push(n)
  const content=[...matrices.keys()].slice(i,i+4).map(matrix).join("\n")
  save(n,prefix()+hs+content)
}
const folds:string[]=[]
for(const [d,cs] of data){
  if(!tab.has("fold"+stem(d))||[effect,str].includes(d))continue
  if(cs.some(c=>c.fields.includes(d))){folds.push(recursiveFold(d));continue}
  const v=fold(d)
  if(d==foreign)save("Foreign",prefix()+v)
  else folds.push(v)
}
save("Folds",prefix()+hs+"from own.Effects use nextE\n"+folds.join("\n"))

import {indexed} from "./indexed"
indexed()
const shared=["Data","Intro","Effects","Indexed","Foreign","Folds",...group]
const required=new Set<string>()
for(const name of snapshot.bodies)for (const m of readFileSync("src/"+name+".antt","utf8").matchAll(/\bX\.([\p{L}\p{N}_']+)/gu))required.add(m[1])
const exp:string[]=[]
for(const path of ["terms.Table","terms.Tuple","terms.Text","terms.Spines",...shared.map(n=>"own."+n)]){
  const [lib,m]=path.split(".")
  const src=readFileSync((lib=="terms"?"../terms/":"")+"src/"+m+".antt","utf8")
  const names=[...src.matchAll(/abbrev pub ([^ ]+) :/g)].map(m=>m[1]).filter(n=>required.delete(n))
  if(names.length)exp.push("pub from "+path+" use "+names.join(", "))
}
if(required.size)throw Error("Unbound tags: "+[...required].join(", "))
writeFileSync("src/Extra.antt",exp.join("\n")+"\n")
for(const name of ["Give","Events","Imports","Another","Sift","Writing","Finish","Replay","Talk"])copyFileSync(import.meta.dir+"/"+name+".antt","src/"+name+".antt")
writeFileSync("src/Lib.antt",["Filter","Roots",...shared,"Extra","Give","Events","Imports","Another","Sift",...snapshot.bodies,"Encode","Writing","Finish","Replay","Talk"].map(m=>"pub mod "+m+"\n").join(""))
