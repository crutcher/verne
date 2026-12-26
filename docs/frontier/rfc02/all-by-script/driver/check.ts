// Only for matching trusted fixtures. The run starts at the decoded state.
// The timer excludes packing, decoding, the round trip and reporting.
import {mkdirSync, readFileSync, unlinkSync, writeFileSync} from "node:fs"
import {resolve} from "node:path"
import {isDeepStrictEqual, parseArgs} from "node:util"
import {showEnding, type Value} from "../../evaluator/answer"
import {generate} from "./generate"
import {state, input, ending, encode, decode} from "./wire"

type Example = {id:string, moves:number, state:Value, log?:[number,Value][], expected:Value}
const {values, positionals} = parseArgs({allowPositionals:true, options:{
    budget:{type:"string"}, repeat:{type:"string", default:"1"}, dump:{type:"string"},
    boot:{type:"boolean"}, profile:{type:"boolean"},
}})
if (!positionals.length || (values.dump && positionals.length != 1))
    throw Error("check.ts [--boot] [--profile] [--repeat N] [--budget N] [--dump FILE] EXAMPLE.json ... (dump takes one example)")
if (!process.env.EVAL_WORK) throw Error("Set EVAL_WORK for scratch files")
const here = import.meta.dir, work = resolve(process.env.EVAL_WORK, "driver")
const bin = resolve(here, "../../../../../bazel-bin/docs/frontier/rfc02/all-by-script/driver/play")
if (readFileSync(here+"/src/codec.rt","utf8") != generate()) throw Error("Run driver/generate.ts and rebuild")
mkdirSync(work, {recursive:true})
const path = work + "/state-" + process.pid + ".bin"

function count(n:number) {
    if (!Number.isSafeInteger(n) || n < 0) throw Error("Expected a nonnegative integer")
    return n
}
const repeat = count(Number(values.repeat))
if (!repeat) throw Error("Repeat count must be positive")

function words(line:string) {
    if (!/^\[\d+(, \d+)*\]$/.test(line)) throw Error("Malformed printer output")
    return line.slice(1,-1).split(", ")
}

function check(row:Example) {
    const budget = count(Number(values.budget ?? count(row.moves)+1))
    const packed: bigint[] = []
    encode(state, row.state, packed)
    const log = row.log ?? []
    packed.push(BigInt(log.length))
    for (const [thread,u] of log) {
        packed.push(BigInt(count(thread)))
        encode(input,u,packed)
    }
    // Both sides target x86-64 Linux.
    writeFileSync(path,new BigUint64Array(packed))
    let p
    try {
        const flags=["dump","boot","profile"].filter(k=>values[k as keyof typeof values]).map(k=>"--"+k)
        p = Bun.spawnSync([bin,path,String(budget),String(repeat),...flags], {maxBuffer:64<<20})
    } finally { unlinkSync(path) }
    if (!p.success) throw Error("Driver failed for "+row.id+" ("+(p.signalCode ?? p.exitCode)+") "+p.stderr.toString().slice(-1200))
    const [report,line,...extra] = p.stdout.toString().trimEnd().split("\n")
    const [n,why,time] = report!.split(" "), moves = count(Number(n)), ns = count(Number(time))/repeat
    const actual = decode(ending,words(line!))
    if (typeof actual == "string" || !["over","budget","uncovered"].includes(why!) ||
        moves > budget || (why == "budget" && moves != budget) || (why == "over") != !!actual.args.length)
        throw Error("Malformed report for " + row.id)
    const verdict = why != "over" ? "-" :
        moves == row.moves && isDeepStrictEqual(actual,row.expected) ? "agrees" : "differs"
    if (verdict == "differs") process.exitCode = 1
    console.log([row.id,moves,why,verdict,ns.toFixed(1),moves ? (ns/moves).toFixed(1) : "-",showEnding(actual.args[0])].join("\t"))
    if (values.dump) {
        const next = decode(state,words(extra.shift()!))
        const resumed = {...row, id:row.id+".resume", moves:count(row.moves-moves), state:next, log:log.slice(moves)}
        writeFileSync(values.dump,JSON.stringify(resumed)+"\n",{flag:"wx"})
    }
    if(values.profile){
        if(extra.length!=moves)throw Error("Incomplete profile")
        for(const [i,tick] of extra.entries()){
            const [label,num,elapsed]=tick.split(" ")
            if(label!="tick" || +num! != i+1)throw Error("Malformed profile")
            console.error([row.id,num,(count(Number(elapsed))/repeat).toFixed(1)].join("\t"))
        }
    }
}

console.log("id\tmoves\treason\tcheck\tns/run\tns/move\tending")
for (const file of positionals) check(JSON.parse(readFileSync(file,"utf8")))
