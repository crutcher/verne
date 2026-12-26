// Feed the typed reader from same-state. Keep the large print outside the repository.
import {mkdirSync, writeFileSync, copyFileSync} from "node:fs"
import {resolve} from "node:path"
import {antt, project} from "../../evaluator/find"

const work=process.env.EVAL_WORK
if(!work)throw Error("Set EVAL_WORK to a scratch folder.")
const dir=resolve(work,"scan")
mkdirSync(dir+"/src",{recursive:true})
writeFileSync(dir+"/antt-project.json",project("safe",{julia:resolve(import.meta.dir,"../../definition")}))
writeFileSync(dir+"/src/Lib.antt","pub mod Roots\n")
copyFileSync(import.meta.dir+"/Roots.antt",dir+"/src/Roots.antt")
const p=Bun.spawnSync([antt(),"print","--standalone","-j","2","--process-memory","4GiB","src/Roots.antt"],
    {cwd:dir,stderr:"inherit",maxBuffer:32*1024*1024})
if(!p.success||!p.stdout.length)throw Error("Cannot print the definition")
writeFileSync(resolve(work,"roots"),p.stdout)
