// Keep standalone AnTT files and large generated terms in scratch space.
import {copyFileSync, mkdirSync, readFileSync, writeFileSync} from "node:fs"
import {stage} from "../print"
const mounts = stage()
const work = mounts.terms+"/../own"
console.log(work)
mkdirSync(work)
mkdirSync(work+"/src")
mkdirSync(work+"/work")
const config = {name:"own", mounts, "native-extensions":["nat","char","string"]}
writeFileSync(work+"/antt-project.json",JSON.stringify(config))
writeFileSync(work+"/src/Lib.antt","pub mod Filter\npub mod Roots\n")
copyFileSync(import.meta.dir+"/Roots.antt",work+"/src/Roots.antt")
copyFileSync(import.meta.dir+"/Filter.antt",work+"/src/Filter.antt")
const p = Bun.spawnSync([process.env.ANTT ?? "antt","print","--standalone","-j",process.env.JOBS??"2","--process-memory","4GiB","src/Roots.antt"],{cwd:work,stderr:"inherit",maxBuffer:32*1024*1024})
if(!p.success)throw Error("Could not print the core")
writeFileSync(work+"/work/roots",p.stdout)
