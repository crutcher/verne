// Julia signatures shared by the independent judge and the Julia process.
export type Pair = { id: string, a: string, b: string }
const leaves = ["Int8", "Int16", "Int32", "UInt8", "Bool"]
const union = (...xs: string[]) => xs.length === 1 ? xs[0] : `Union{${xs.join(",")}}`
const val = (x: string) => `Val{${x}}`
const tuple = (...xs: string[]) => `Tuple{${xs.join(",")}}`
const power = (x: string, n: number) => n < 0 ? tuple(`Vararg{${x}}`) : tuple(...Array(n).fill(x))
const under = (x: string, ...bs: string[]) => x + " where {" + bs.join(",") + "}"
const u = union(...leaves.slice(0, 3))

// Labels omit one leaf. Each allowed constant under Val omits two.
// Every proper subset has a common leaf. All labels together have none.
export function missing(n: number, length: number): Pair {
    const xs = leaves.slice(0, n), labels: string[] = [], arms: string[] = []
    for (let i = 0; i < n; i++) {
        labels.push(val(union(...xs.filter((_, k) => k !== i))))
        for (let j = 0; j < i; j++)
            arms.push(val(union("T", ...xs.filter((_, k) => k !== i && k !== j))))
    }
    return { id: `omit-${n}/${length}`, a: power(union(...labels), length),
        b: under(power(union(...arms), length), "T<:" + union(...xs)) }
}

export function examples(): Pair[] {
    const l = union(val("Int8"), val(union("Int8", "Int16")), val(u))
    const r = union(val("T"), val("S")), d = union("T", "S")
    const chain = (t: string) => under(t, "Int8<:T<:" + u, "T<:S<:" + u)
    return [
        { id: "chain", a: power(l, 3), b: chain(power(r, 3)) },
        { id: "chain-tail", a: power(l, -1), b: chain(power(r, -1)) },
        { id: "two-slots", a: power(l, 2), b: chain(power(r, 2)) },
        { id: "separator", a: tuple(l, l, "Bool", l), b: chain(tuple(r, r, "Bool", r)) },
        { id: "diagonal", a: power(u, 3), b: under(power(d, 3), "T<:" + u, "S<:" + u) },
        { id: "lower", a: under(power("T", 2), "Int8<:T<:" + u), b: power("Int8", 2) },
        missing(3, 2), missing(3, 3), missing(4, 3), missing(4, 4)
    ]
}

// A repeatable, stratified sample. Two broad groups mutate a correlated pair.
// The last targets repeated slots. It includes passing and failing controls.
export function randomPairs(count: number, seed: number): Pair[] {
    function pick<T>(xs: T[]): T {
        seed ^= seed << 13
        seed ^= seed >>> 17
        seed ^= seed << 5
        return xs[(seed >>> 0) % xs.length]
    }
    const pairs: Pair[] = []
    for (let i = 0; i < count; i++) {
        const xs = leaves.slice(0, pick([2, 3]))
        const x = pick(xs), y = pick(xs.filter(v => v !== x)), top = union(...xs)
        const wrap = pick(["Val", "Vector", "Type"])
        const tag = (t: string) => `${wrap}{${t}}`
        const id = "random-" + i
        if (i % 3 === 2) {
            const n = pick([2, 3, 4, -1])
            const mid = union(x, y)
            const labels = pick([[x, mid, top], [x, y, top], [x, top], [x, y, mid]])
            const alphabet = union(...[...new Set(labels)].map(tag))
            const target = union(tag("T"), tag("S"))
            const first = pick(["", x + "<:"]) + "T<:" + top
            const second = pick(["T<:S<:" + top, "S<:" + top, "S<:T"])
            pairs.push({ id, a: power(alphabet, n), b: under(power(target, n), first, second) })
            continue
        }
        function quantified(body: string) {
            const first = pick(["", x + "<:", y + "<:"]) + "T<:" + top
            const second = pick(["S<:T", "S<:" + top, "T<:S<:" + top, x + "<:S<:" + top])
            return under(body, first, second)
        }
        const arms = ["T", "S", x, y, union("T", x), union("S", y), union("T", "S")]
        // S is invariant, including when its declared lower bound depends on T.
        const slots = [tag("S"), pick(["T", union("T", x), tag("T")])]
        if (i % 3 === 0) {
            slots.push(pick(arms), pick(arms))
        } else {
            slots.push(pick([tag(union("T", x)), union(tag("T"), tag("S")), tag(union("T", "S"))]))
        }
        if (pick([true, false])) slots.reverse()
        const a = quantified(tuple(...slots))
        if (pick([true, false])) {
            const k = pick(slots.map((_, j) => j))
            if (slots[k] !== tag("S"))
                slots[k] = slots[k].includes(wrap) ? tag(pick(arms)) : pick(arms)
        }
        pairs.push({ id, a, b: quantified(tuple(...slots)) })
    }
    return pairs
}
