// Ask one question per process. Construct the two types in that process too.
import { fit } from "./fit.ts"
import { examples, randomPairs, type Pair } from "./pairs.ts"

const julia = Bun.env.JULIA ?? (process.env.JULIAS ?? "/opt") + "/julia-1.14.0-rc2/bin/julia"
function ask(expr: string, setup = ""): boolean {
    const child = Bun.spawnSync(["timeout", "10s", julia, "-O1", "--startup-file=no", "--threads=1",
        "-e", setup + "\nprintln(" + expr + ")"], {
        env: { ...Bun.env, OPENBLAS_NUM_THREADS: "1", JULIA_NUM_GC_THREADS: "1" },
    })
    const out = child.stdout.toString().trim()
    if (child.exitCode !== 0 || !["true", "false"].includes(out))
        throw Error(`${expr} exited ${child.exitCode} ${out} ${child.stderr.toString()}`)
    return out === "true"
}

function compare({ id, a, b }: Pair, random: boolean) {
    const r = fit(a, b)
    if (r.answer === "open") throw Error(id + " " + r.reason)
    const j = ask(`(${a}) <: (${b})`)
    const mismatch = j !== (r.answer === "yes")
    let note = ""
    if (mismatch && r.witness) {
        const x = r.witness
        if ((a + b).includes("Type{")) {
            const key = `Tuple{map(t -> t isa Type ? Core.TypeEgal{t} : typeof(t), ${x})...}`
            note = ` key=${ask(`${key} <: (${a})`)}/${ask(`${key} <: (${b})`)}`
        } else {
            const l = ask(`${x} isa (${a})`), h = ask(`${x} isa (${b})`)
            note = ` isa=${l}/${h}`
        }
        note += " " + x
    }
    if (!random || mismatch) {
        console.log(`${id} fit=${r.answer} julia=${j}${note}`)
        if (random) console.log("  " + a + "\n  " + b)
    }
    return r.answer + "/" + j
}

for (const p of examples()) compare(p, false)
const counts: Record<string, number> = {}
const seed = 27122026, count = Number(Bun.argv[2] ?? "144")
if (!Number.isSafeInteger(count) || count < 0) throw Error("Expected a non-negative count")
const unique = new Set<string>()
for (const p of randomPairs(count, seed)) {
    unique.add(p.a + "|" + p.b)
    const outcome = compare(p, true)
    counts[outcome] = (counts[outcome] ?? 0) + 1
}
console.log({ seed, count, unique: unique.size, counts })

// An abstract positive claim can be checked here on all nine tag pairs.
// No signature in this example tests the contents of an integer.
const lower = examples().find(p => p.id === "lower")!
const tags = ["Int8", "Int16", "Int32"]
const admitted: string[] = []
for (const x of tags) for (const y of tags)
    if (ask(`(${x}(0),${y}(0)) isa (${lower.a})`)) admitted.push(x + "/" + y)
console.log("lower admits", admitted.join(" "))

// Move the Bool together with its formal parameter. Use an ordinary
// variadic fallback to see which method runs on the concrete arguments.
for (const position of [3, 2]) {
    const args = Array(3).fill("Int16"), params = Array(3).fill("Union{T,S}")
    args.splice(position, 0, "Bool")
    params.splice(position, 0, "Bool")
    const where = "where {Int8<:T<:Union{Int8,Int16},Int8<:S<:Union{Int8,Int16}}"
    const a = `Tuple{${args}}`, b = `Tuple{${params}} ${where}`
    const x = "(" + args.map(t => t + "(0)").join(",") + ")"
    const methods = `f(args...) = false\nf(::${params.join(",::")}) ${where} = true`
    console.log(`Bool in slot ${position + 1} fit=${fit(a, b).answer} julia=${ask(`${a} <: (${b})`)}` +
        ` isa=${ask(`${x} isa (${b})`)} specialized=${ask("f" + x, methods)}`)
}

// This last control goes outside the judge. Exact dispatch keys preserve
// individual type objects even when ordinary tuple tags lose them.
const objects = "U=Tuple{Int8}; u=Tuple{S} where S<:Int8; "
const key = "Tuple{Core.TypeEgal{U},Core.TypeEgal{u}}"
const both = "Tuple{Type{U},Type{U}}", same = "(Tuple{T,T} where T)"
for (const question of [`${key} <: ${both}`, `${both} <: ${same}`, `${key} <: ${same}`,
    "u isa Type{U}", `(U,u) isa ${both}`])
    console.log(question, ask(question, objects))
for (const method of ["f(::Type{U},::Type{U})=true", "f(::T,::T) where T=true"])
    console.log(method, "applicable", ask("applicable(f,U,u)", objects + method))
