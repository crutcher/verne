// How often does main-pace's show variant agree with the complete session?
import {readFileSync} from "node:fs"
const y=process.argv[2], t=y+"/../main-pace/tables/"
const read=(p:string)=>readFileSync(p,"utf8")
// grade.ts:82–92 stores up to 3000 bytes in a Latin-1 string.
type Run={out:string,status:number}
const table=JSON.parse(read(t+"head-show.json")) as {id:string,code:number,got:Run,want:Run}[]
const lot=new Set(read(import.meta.dir+"/lot.tsv").trim().split("\n").map(l=>l.split("\t")[0]))
const both=new Set(read(t+"cross.tsv").split("\n").filter(l=>l.endsWith("\tD\tright\tright")).map(l=>l.split("\t")[0]))
const bad=[], other=[], fail=[]
for(const {id,code,got,want} of table){
    if(!both.has(id)&&!lot.has(id))continue
    const x=JSON.parse(read(y+"/rc1/"+id+".json"))[0] as {out:number[],status:number}
    if(got.out.length>=3000||want.out.length>=3000)throw Error("Check truncated result "+id)
    const same=(out:Run)=>x.status===out.status&&Buffer.from(x.out).toString("latin1")===out.out
    if(lot.has(id)&&!same(want))bad.push(id)
    if(both.has(id)&&!same({...got,status:code})){
        other.push(id)
        if(code===1)fail.push(id)
        if(id==="D0799"||id==="D0844")console.log(id,JSON.stringify(Buffer.from(x.out).toString()),x.status,JSON.stringify(got.out),code)
    }
}
console.log("Different rc1 runs in draw",bad.length,bad.join(" "))
console.log("Different on double success",other.length,"of",both.size,other.join(" "))
console.log("Of which exit 1",fail.length,fail.join(" "))
