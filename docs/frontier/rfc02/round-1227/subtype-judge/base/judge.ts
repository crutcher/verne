import { args, Cover, isWhere, Stop, tuple, type Tree, type World } from "./cover.ts"
import { readFileSync } from "node:fs"
import { rules, Trial } from "./extension.ts"

type Value = { expr: string, shape: Tree }
type Context = { world: World, values: Value[], omit: string, options?: string[] }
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
function* proposals(a: Tree, {world, values, options}: Context): Generator<Value[]> {
    const fresh = () => options ? new Trial(world, options, true) : new Cover(world)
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
    }
}

function decide(a: Tree, b: Tree, ctx: Context) {
    const judge = () => ctx.options ? new Trial(ctx.world, ctx.options) : new Cover(ctx.world, ctx.omit)
    const proof = judge().check(a,b)
    if (proof.status === "cover") return { result: "yes", cover: proof.trace }
    const fn = head(a)[1]
    const seen = new Set<string>()
    for (const word of proposals(a, ctx)) {
        const expr = word.map(v => v.expr).join(", ")
        if (seen.has(expr)) continue
        seen.add(expr)
        const key: Tree = [tuple, fn, ...word.map(v => v.shape)]
        const accept = judge().check(key,a)
        if (accept.status !== "cover") continue
        const reject = judge().check(key,b)
        if (reject.status === "clash")
            return {result: "no", expr, key, ids: word.map(v => values.indexOf(v)+1),
                accept: accept.trace, exclude: reject.trace}
    }
    return {result: "open", issue: proof.trace.at(-1), tried: seen.size}
}

const run = (omit = "", library = values) =>
    pairs.map(p => ({...p, ...decide(p.a,p.b,{world, values:library, omit})}))
const more = Bun.argv.includes("--trial")
const out = more ? pairs.map(p => ({...p, ...decide(p.a,p.b,{world,values,omit:"",options:rules})})) : run()
await Bun.write(dir + "/certificates.jsonl", out.map(o => JSON.stringify(o)).join("\n")+"\n")
for (const group of ["arity","overlap"]) {
    const sample = out.filter(x => x.group === group)
    console.log(group, ["yes","no","open"].map(k => k+"="+sample.filter(x => x.result === k).length).join(" "))
}
for (const x of out) if (x.result === "open")
    console.log(x.idx,x.direction,x.name,x.tried,x.issue?.slice(0,90))
const calls = out.filter(x => x.result === "no").map(x =>
    [x.idx, x.direction, x.ids!.join(","), JSON.stringify(x.key)].join("\t"))
await Bun.write(dir + "/calls.tsv", calls.join("\n")+"\n")

// Measure how often the draw actually exposes competition. A simultaneous
// hit is useful diagnostic evidence, never a substitute for a cover.
if (!more) {
    const shared: string[] = []
    for (const {idx, a, b, direction} of pairs) {
        if (direction !== "ab") continue
        const ctx = {world, values, omit:""}
        nextPair: for (const source of [a,b]) {
            for (const word of proposals(source, ctx)) {
                const key: Tree = [tuple, head(a)[1], ...word.map(v => v.shape)]
                if ([a,b].every(t => new Cover(world).check(key,t).status === "cover")) {
                    shared.push([idx,"ab",word.map(v => values.indexOf(v)+1).join(","),JSON.stringify(key)].join("\t"))
                    break nextPair
                }
            }
        }
    }
    await Bun.write(dir+"/shared.tsv",shared.join("\n")+"\n")
}

if (more) {
    const recipes = readFileSync(import.meta.dir+"/recipes.tsv", "utf8").trimEnd().split("\n")
        .map(s => s.split("\t")[0])
    const original = values.slice(0,100)
    const trial = (p: typeof pairs[number], library: Value[], options: string[]) =>
        decide(p.a,p.b,{world, values:library, omit:"", options})
    const gaps = pairs.filter(p => trial(p,original,[]).result === "open")
    const changes = []
    for (const name of [...new Set(recipes), "all recipes", ...rules, "all rules", "both"]) {
        const library = values.filter((_, i) => i < 100 || name === "all recipes" ||
            name === "both" || recipes[i-100] === name)
        const options = ["all rules","both"].includes(name) ? rules : [name]
        const fixed = gaps.filter(p => trial(p, library, options).result !== "open")
        console.log(name, fixed.length)
        changes.push(name+"\t"+fixed.map(p => p.idx+p.direction).join(","))
    }
    await Bun.write(dir+"/changes.tsv",changes.join("\n")+"\n")
}

// Repeat with smaller value libraries and with one proof rule disabled.
// A short first-pass score and full coverage are different claims.
if (Bun.argv.includes("--variants")) {
    const variants: string[] = []
    for (const [omit, library] of [
        ["kind,heads",values.slice(0,93)], ["kind,heads",values],
        ["",values.slice(0,93)], ["parent",values], ["parameter",values],
        ["tail",values], ["union",values], ["diagonal",values],
    ] as [string,Value[]][]) {
        const results = run(omit, library)
        const opens = results.filter(x => x.result === "open")
        const changed = results.filter((x,i) => x.result !== "open" &&
            out[i].result !== "open" && out[i].result !== x.result)
        if (changed.length) throw Error("conflicting decisions")
        const title = (omit || "none") + " off, " + library.length + " values"
        console.log(title, "open", opens.length)
        variants.push(title+"\t"+opens.map(x => x.idx+x.direction).join(","))
    }
    await Bun.write(dir+"/variants.tsv",variants.join("\n")+"\n")
}
