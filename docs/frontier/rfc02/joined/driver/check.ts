// Check every word of the ending before scoring a program. The image
// producer has already compared this ending with the visible rc1 outcome.
// Each invocation gets its own deadline. A timeout scores no moves.
import {appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs"
import {resolve} from "node:path"
import {parseArgs} from "node:util"
import {encode, ending} from "../../all-by-script/driver/wire"
import {tree, fixture as writeTree} from "./tree"

const {values,positionals} = parseArgs({allowPositionals:true, options:{
    limit:{type:"string",default:"10"}, fuel:{type:"string",default:"2000000000"},
    stretch:{type:"string"}, output:{type:"string",default:"runs"},
    count:{type:"string"}, shard:{type:"string",default:"0/1"},
    bridge:{type:"boolean"}, budget:{type:"string"}, player:{type:"string"},
    tree:{type:"boolean"},
}})
const work = process.env.EVAL_WORK!
const player = values.player ?? resolve(import.meta.dir, "../../../../../bazel-bin/docs/frontier/rfc02/joined/driver/play")
const corpus = work+"/corpus", out = resolve(work,values.output)
mkdirSync(out,{recursive:true})
const read = (file:string) => readFileSync(file,"utf8")
const [part,total] = values.shard.split("/").map(Number)
const ids = read(corpus+"/manifest.tsv").trimEnd().split("\n").slice(1).map(x=>x.split("\t"))
    .filter(([id,_,status])=>positionals.length ? positionals.includes(id) : status==="right")
    .slice(0,values.count ? Number(values.count) : undefined)
    .filter((_,i)=>i%total===part)
const header = values.bridge ? "id\twords\tencode_ns\tdecode_ns" :
    "id\tstatus\tmoves\tfast\tslow\tswitches\trun_ns\twall_s\tlimit_s\tending\tstdout_bytes\tstderr_bytes\trequests"
const table = out+"/"+(values.bridge ? "bridge" : "runs")+"-"+part+".tsv"
if (!existsSync(table)) writeFileSync(table,header+"\n")
const done = new Set(read(table).split("\n").map(x=>x.split("\t")[0]))
function save(fields:(string|number)[]) {
    const row = fields.join("\t")
    appendFileSync(table,row+"\n")
    console.log(row)
}
if (!existsSync(player)) throw Error("Build the driver first")
for (const [id] of ids) {
    if (done.has(id)) continue
    const root = corpus+"/"+id
    const wide = values.tree || existsSync(root+".wide.json")
    const file = wide ? out+"/"+id+".tree" : root+".bin"
    const meta = root+(wide ? (existsSync(root+".wide.json") ? ".wide" : ".full") : "")+".json"
    if (!existsSync(meta) || !wide && !existsSync(file)) {
        console.warn("No fixture for "+id)
        continue
    }
    const fixture = JSON.parse(read(meta))
    if (wide) {
        if (values.bridge) throw Error("Round trips start from typed states")
        writeTree(file,fixture.state,fixture.log)
    }
    const args = values.bridge ? ["roundtrip"] :
        [work+"/program.bin", values.budget ?? String(fixture.moves+1), values.fuel, values.stretch ?? (wide ? "128" : "1")]
    if (wide) args.push("tree")
    const start = performance.now()
    const p = Bun.spawnSync(["timeout","--signal=KILL",values.limit,player,file,...args],
        {maxBuffer:32*1024*1024})
    const wall = ((performance.now()-start)/1000).toFixed(4)
    if (!p.success) {
        const timeout = p.signalCode==="SIGKILL" || [124,137].includes(p.exitCode)
        if (!timeout) writeFileSync(out+"/"+id+".log",p.stderr)
        if (values.bridge) throw Error("bridge failed for "+id+" "+p.stderr.toString().slice(0,500))
        save([id,timeout?"timeout":"exit-"+(p.signalCode??p.exitCode),"-","-","-","-","-",wall,values.limit,"-","-","-","-"])
        continue
    }
    const result = p.stdout.toString().trimEnd().split("\n")
    if (values.bridge) {
        const [label,words,encode,decode] = result[0].split(" ")
        if (label!=="roundtrip" || !Number(words)) throw Error("No roundtrip")
        save([id,words,encode,decode])
        continue
    }
    const lines = new Map(result.map(x=>[x.split(" ")[0], x.slice(x.indexOf(" ")+1)]))
    const [count,reason,fast,slow,switches,ns] = lines.get("run")!.split(" ")
    const actual:string[] = (lines.get("end")??lines.get("tree"))!.match(/\d+/g) ?? []
    const answer:bigint[] = []
    if (lines.has("tree")) answer.push(...tree(ending,fixture.expected))
    else encode(ending,fixture.expected,answer)
    const outHex = (k:string) => Buffer.from(JSON.parse(lines.get(k)!)).toString("hex")
    const stdout = outHex("out"), stderr = outHex("err")
    const requests = JSON.parse(lines.get("requests")!)
    const failed:string[] = []
    if (reason!=="over") failed.push(reason)
    if (+count !== fixture.moves) failed.push("length")
    if (actual.join(",") !== answer.join(",")) failed.push("ending")
    if (stdout!==fixture.stdout) failed.push("stdout")
    if (stderr!==fixture.stderr) failed.push("stderr")
    if (requests.join(",")!==fixture.requests.join(",")) failed.push("requests")
    const misses = result.filter(x=>x.startsWith("slow ")).map(x=>x.slice(5).replace(" ","\t"))
    if (misses.length!==+slow || +fast + +slow !== +count) throw Error("Lost trace rows")
    if (misses.length) writeFileSync(out+"/"+id+".slow",misses.join("\n")+"\n")
    if (failed.length) writeFileSync(out+"/"+id+".log",p.stdout)
    const kind = fixture.expected.args[0].ctor.split(".").at(-1)
    save([id,failed.join("+")||"ok",count,fast,slow,switches,ns,wall,values.limit,
        failed.length?"-":kind,stdout.length/2,stderr.length/2,requests.length])
}
