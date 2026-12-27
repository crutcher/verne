// Quote move once. The sample inputs are separate roots. They can
// contribute neither code nor shortcuts to the program being measured.
import { resolve } from "node:path"
import { antt, read, write, index } from "./stage"
import { quoteAll } from "./front"
import { emit } from "./backend"
import { regressions } from "./regressions"
import { code, Op, type V, Kind, pair, num, zero, equal, field, loadCode, nil } from "../melt/values"
import { run, stats } from "../melt/counter"

// Time the in-memory interpreter and comparison of every result. Both
// programs get five warm runs. They have different state representations.
export function benchmark(label:string, moves:number, tests:(()=>void)[], repeats:number) {
    const replay=()=>{for (const test of tests) test()}
    for (let j=0;j<5;j++) replay()
    const start=performance.now()
    for (let j=0;j<repeats;j++) replay()
    const mean=(performance.now()-start)/1000/repeats
    console.log(label,"Core",moves,"moves, mean seconds",mean.toFixed(6),"over",repeats,"replays")
}

export function prepare(dir:string) {
    const inputs=read(dir+"/src/Inputs.antt")
    const cases=Array.from(inputs.matchAll(/^abbrev pub (\w+Case\d+) : Case/gm),m=>m[1])
    if (!cases.length) throw Error("No tests")
    write(dir+"/src/Whole.antt",`from Prim.Native.Nat use ℕ
from std.List use List
from std.Option use Option
from Rattle.ir.specs use CodeInfo
from Rattle.eval.specs.EvalIr use State, Moved, move
use sample.Inputs

abbrev root : ℕ → CodeInfo → Option (List CodeInfo) → State → Moved
root = move

${cases.map(k=>"abbrev "+k+" : Inputs.Case\n"+k+" = Inputs."+k).join("\n")}`+"\n")
    index(dir)
    antt(dir,"check","src/Whole.antt")
    const text = antt(dir,"print","--standalone","src/Whole.antt")
    write(dir+"/work/roots",text+"\n")
}

export async function whole(dir:string, counts?:Record<string,number>) {
    const start=performance.now()
    const program=await quoteAll(dir,resolve(import.meta.dir,"../one-evaluator/gen"))
    const quoted=performance.now()
    const out=emit(program)
    if (!out.text.trimEnd().split("\n").at(-1)!.startsWith(out.entry+" = ")) throw Error("Missing root")
    const printed=performance.now()
    const path=dir+"/whole.core"
    write(path,out.text)
    const {root,size}=loadCode(path)
    console.log("Whole move",size,"shared Core nodes,",out.text.length,"bytes")
    console.log("Quotation seconds",((quoted-start)/1000).toFixed(3),"emission",((printed-quoted)/1000).toFixed(3))
    regressions(dir,out)

    // Quote the ground input tables separately, using their own root.
    const cases=[...program.core.raw.keys()].filter(k=>/^"sample\.Inputs\.\w+Case\d+"$/.test(k))
    if (!cases.length) throw Error("Missing cases")
    const name=(key:string)=>key.split(".").at(-1)!.slice(0,-1)
    if (counts && cases.map(name).sort().join()!==Object.keys(counts).sort().join()) throw Error("Missing case")
    const {compile}=await import(dir+"/quoter/quote.ts")
    const terms=new Map()
    for (const k of program.core.reach(cases)) terms.set(k,compile(k))
    const inputs=emit({...program,terms,root:cases.at(-1)!})
    write(dir+"/inputs.core",inputs.text)
    write(dir+"/inputs.json", JSON.stringify(Object.fromEntries(cases.map(k=>[name(k),inputs.globals.get(k)!]))))
    const call=code(Op.Call)
    const bank=new Map()
    const tests:(()=>void)[]=[]
    function runCase(key:string) {
        const input=inputs.globals.get(key)!
        write(dir+"/one.core",inputs.text+"answer = "+input+"\n")
        const data=run(loadCode(dir+"/one.core").root,zero)
        if (!data) throw Error("Failed to load "+key)
        tests.push(()=>replay(key,data,false))
        return replay(key,data,true)
    }
    function replay(key:string,data:V,verbose:boolean) {
        const ci=field(data,0), bs=pair(num(1),pair(field(data,3),zero))
        let state=field(data,1), expected=field(data,2)
        const t=stats()
        const start=performance.now()
        let step=run(root,zero,t)!
        for (const x of [num(1),ci,bs]) step=run(call,pair(step,x),t)!
        let n=0
        while (expected.a.n===1n) {
            if (verbose && process.env.PROGRESS) console.log(key, n, "pc",String(field(state,1).n),"ops",t.ops)
            const before=t.ticks
            const next=run(call,pair(step,state),t,2_000_000_000,bank)
            if (!next) console.log("Stopped after",t.ticks-before,"ticks")
            const answer=field(expected.b,0)
            if (!next || !equal(next,answer)) throw Error("Move mismatch "+key+" at "+n+" pc "+field(state,1).n+" "+difference(next,answer))
            state=field(next.b,0)
            expected=expected.b.b
            n++
        }
        if (!n || !equal(expected,nil)) throw Error("Missing trace end")
        const seconds=(performance.now()-start)/1000
        if (counts && n!==counts[name(key)]) throw Error("Wrong trace length")
        if (verbose) console.log(key,n,"moves,",t.ops,"charged Core operations,",seconds.toFixed(4),"s")
        return n
    }
    const common=cases.filter(k=>/^(f|sum)Case/.test(name(k)))
    const rest=cases.filter(k=>!common.includes(k))
    const sum=(keys:string[])=>keys.map(runCase).reduce((a,b)=>a+b,0)
    const n=sum(common)
    benchmark("Whole",n,tests,5)
    console.log(n+sum(rest),"whole-move results matched")
}
function difference(x:V|undefined,y:V):string {
    if (!x) return "no answer"
    if (x.k!==y.k) return "kind "+x.k+" vs "+y.k
    if (x.k===Kind.Num) return x.n+" vs "+y.n
    return !equal(x.a,y.a)?"L"+difference(x.a,y.a):"R"+difference(x.b,y.b)
}
if (import.meta.main) {
    const dir=resolve(process.argv[2])
    if (!process.argv.includes("--reuse")) prepare(dir)
    await whole(dir)
}
