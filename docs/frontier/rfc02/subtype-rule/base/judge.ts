import { args, Cover, isWhere, Stop, tuple, type Tree, type World } from "./cover.ts"
import { readFileSync } from "node:fs"
import { rules, Trial, Wide } from "./extension.ts"
import { literals, Witness } from "./witness.ts"
const wider = process.env.WIDER === "1" && process.env.FRESH === "1"
const Search = wider ? Witness : Wide

type Value = { expr: string, shape: Tree }
type Context = { world: World, values: Value[], omit: string, options: string[], wide?: boolean }
const dir = Bun.argv[2]
function lines(name: string) {
    return readFileSync(dir + "/" + name + ".tsv", "utf8").trimEnd().split("\n").map(s => s.split("\t"))
}
const world: World = new Map(lines("parents").map(([key, abs, t]) =>
    [key, {abstract: abs === "true", parent: JSON.parse(t)}]))
const values = lines("values").map(([expr, t]) => ({expr, shape: JSON.parse(t)}))
const pairs = lines("pairs").flatMap(([group, name, i, j, left, right], idx) =>
    ["ab","ba"].map(direction => ({ group, name, idx: idx+1, direction,
        a: JSON.parse(direction === "ab" ? left : right) as Tree,
        b: JSON.parse(direction === "ab" ? right : left) as Tree })))

function head(t: Tree, env?: Cover) {
    while (isWhere(t)) t = env ? env.introduce(t, false) : t[3]
    if (t[0] !== tuple) throw Error("expected a tuple")
    return t
}

// Propose short words using isolated slot filters. A proposal buys no
// evidence. Both whole checks below start from empty environments.
function* proposals(a: Tree, {world, values, options, wide}: Context): Generator<Value[]> {
    const fresh = () => wide ? new Search(world,true) : new Trial(world, options, true)
    try { head(a, fresh()) }
    catch (e) { if (e instanceof Stop) return; throw e }
    const slots = args(head(a)).slice(1)
    const tail = slots.at(-1)?.[0] === "tail" ? slots.pop() : undefined
    const choices = [...slots, ...(tail ? [tail[1]] : [])].map((_, j) => values.filter(x => {
        const c = fresh()
        const sig = head(a, c)
        const t = sig[j+2] as Tree
        return c.check(x.shape, t[0] === "tail" ? t[1] : t).status === "cover"
    }))
    for (const extra of tail ? [0,1,2] : [0]) {
        const columns = choices.slice(0,slots.length)
        for (let j = 0; j < extra; j++) columns.push(choices.at(-1)!)
        if (columns.some(col => !col.length)) continue
        const base = columns.map(col => col[0])
        yield base
        for (const [j, col] of columns.entries()) for (const x of col.slice(1)) {
            const w = base.slice()
            w[j] = x
            yield w
        }
        for (const x of values)
            yield columns.map((col, k) => col.includes(x) ? x : base[k])
        if (!wide) continue
        // A projected parameter can force a second change to the
        // first proposal. Try pairs of columns in a bounded search.
        let budget = 12000
        iPair: for (let i=0;i<columns.length;i++) for (let j=i+1;j<columns.length;j++) {
            for (const x of columns[i]) for (const y of columns[j]) {
                if (--budget < 0) break iPair
                const w = base.slice()
                w[i] = x
                w[j] = y
                yield w
            }
        }
    }
}

function decide(a: Tree, b: Tree, ctx: Context) {
    const trial = () => new Trial(ctx.world, ctx.options)
    const judge = () => ctx.wide ? new Search(ctx.world) : trial()
    const proof = (ctx.wide ? new Wide(ctx.world) : trial()).check(a,b)
    if (proof.status === "cover") return { result: "yes", cover: proof.trace }
    if (wider && ctx.wide) {
        a = literals(a)
        b = literals(b)
    }
    const fn = head(a)[1]
    const seen = new Set<string>()
    for (const word of proposals(a, ctx)) {
        const expr = word.map(v => v.expr).join(", ")
        if (seen.has(expr)) continue
        seen.add(expr)
        const key: Tree = [tuple, fn, ...word.map(v => v.shape)]
        const accept = judge().check(key,a)
        if (accept.status !== "cover") continue
        const other = judge()
        const reject = other.check(key,b)
        if (reject.status === "clash" && !(other instanceof Wide && other.choice))
            return {result: "no", expr, key, ids: word.map(v => values.indexOf(v)+1),
                accept: accept.trace, exclude: reject.trace}
    }
    return {result: "open", issue: proof.trace.at(-1), tried: seen.size}
}

if (Bun.argv.includes("--ablate")) {
    const recipes = readFileSync(import.meta.dir+"/recipes.tsv","utf8").trimEnd().split("\n")
        .map(s => s.split("\t")[0])
    const original = values.slice(0,100)
    const trial = (p: typeof pairs[number], library: Value[], options: string[]) =>
        decide(p.a,p.b,{world, values:library, omit:"", options})
    const previous = pairs.map(p => trial(p,original,[]).result)
    const gaps = pairs.filter((_,i) => previous[i] === "open")
    const changes = []
    for (const name of [...new Set(recipes), "all recipes", ...rules, "all rules", "both"]) {
        const library = values.filter((_, i) => i < 100 || name === "all recipes" ||
            name === "both" || recipes[i-100] === name)
        const options = ["all rules","both"].includes(name) ? rules : [name]
        const fixed = gaps.filter(p => trial(p, library, options).result !== "open")
        changes.push(name+"\t"+fixed.map(p => p.idx+p.direction).join(","))
    }
    await Bun.write(dir+"/changes.tsv",changes.join("\n")+"\n")
    await Bun.write(dir+"/baseline",previous.join("\n")+"\n")
}

const out = pairs.map(p => ({...p, ...decide(p.a,p.b,{world,values,omit:"",options:rules,wide:true})}))
await Bun.write(dir + "/certificates.jsonl", out.map(o => JSON.stringify(o)).join("\n")+"\n")
for (const x of out) if (x.result === "open")
    console.log(x.idx,x.direction,x.name,x.tried,x.issue?.slice(0,90))
const calls = out.filter(x => x.result === "no").map(x =>
    [x.idx, x.direction, x.ids!.join(","), JSON.stringify(x.key)].join("\t"))
await Bun.write(dir + "/calls.tsv", calls.map(c=>c+"\n").join(""))
