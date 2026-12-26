// Measure the exact set selected by the most recent collections. Count
// each method once, excluding Solo and the states after a first move.
import {readFileSync,writeFileSync,mkdtempSync} from "node:fs"
import {resolve} from "node:path"
const work=process.env.EVAL_WORK
if(!work)throw Error("Set EVAL_WORK")
const out=mkdtempSync(work+"/measure-"), root=resolve(import.meta.dir,"..")
const repeat=Number(process.argv[2]??20)
const read=(s:string)=>readFileSync(s,"utf8")
const groups=new Map<string,string[]>()
for(const name of "Flow First Direct Depth Methods Words Programs Extras Gcd Push Reverse Control Values".split(" ")){
    const table=read(work+"/programs/"+name+".tsv").trimEnd().split("\n").map(s=>s.split("\t"))
    groups.set(name,table.filter(t=>t[2]=="right").map(t=>work+"/programs/"+t[0]+".json"))
}
const ids="C007 C044 C045 C048 C049 C051 C053 C055 C171".split(" ")
groups.set("Scripts",ids.map(s=>work+"/yard/programs/"+s+".t001.json"))
const results=["group\tid\tmoves\texpected moves\treason\tcheck\tns/run\tns/move"]
const ticks=["id\tmove\tns"]
const command=(args:string[])=>{
    const p=Bun.spawnSync([process.execPath,...args],{cwd:root,maxBuffer:64<<20})
    if(!p.success)throw Error(p.stderr.toString().slice(-500)+"\n"+p.stdout.toString().slice(-500))
    return {lines:p.stdout.toString().trimEnd().split("\n"),times:p.stderr.toString().trimEnd().split("\n")}
}
for(const [group,files] of groups){
    const scripts=group=="Scripts"
    let finished=0,moves=0,ns=0
    for(const batch of scripts?files.map(f=>[f]):[files]){
        const dump=out+"/"+finished+".end"
        const {lines,times}=command(["driver/check.ts","--boot","--repeat",String(repeat),
            ...(scripts?["--profile","--dump",dump]:[]),...batch])
        if(lines.length!=batch.length+1)throw Error("Missing result")
        for(const [i,line] of lines.slice(1).entries()){
            const [id,n,why,verdict,total,perMove]=line.split("\t")
            const fixture=JSON.parse(read(batch[i]!))
            if(id!=fixture.id)throw Error("Wrong result")
            results.push([group,id,n,fixture.moves,why,verdict,total,perMove].join("\t"))
            if(verdict=="agrees"){
                if(scripts)command(["examples/yardstick.ts","--verify",dump])
                finished++
                moves+=Number(n)
                ns+=Number(total)
            }
        }
        if(scripts)ticks.push(...times)
    }
    console.log(group,finished+"/"+files.length,moves,"completed moves",moves?(ns/moves).toFixed(1)+" ns/move":"")
}
writeFileSync(out+"/results.tsv",results.join("\n")+"\n")
writeFileSync(out+"/ticks.tsv",ticks.join("\n")+"\n")
console.log(out)
