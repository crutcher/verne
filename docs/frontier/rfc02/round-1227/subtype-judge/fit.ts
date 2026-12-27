// A letter is a representative Julia value. Its spelling is also its key.
// Row i at slot j records which non-concrete bindings have spent their one use.
const atoms = ["Bool", "Int8", "Int16", "Int32", "UInt8"]
const subset = (x: number, y: number) => (x & y) === x
const single = (x: number) => (x & (x - 1)) === 0 // also true for bottom
function name(x: number): string {
    const bits = atoms.filter((_, i) => x & (1 << i))
    return bits.length === 1 ? bits[0] : `Union{${bits.join(",")}}`
}
function requireFit(ok: unknown, why: string): asserts ok {
    if (!ok) throw new RangeError(why)
}

type Term = { head: string, args?: Term[] }
type Bound = { v: string, low: Term, high: Term }

// Parse only the printed fragment. No Julia evaluation or subtyping here.
function parse(source: string) {
    requireFit(source.length < 8192, "input too long")
    const tokens = source.match(/\w+|<:|\S/g) ?? []
    let p = 0
    function take(s: string) {
        if (tokens[p] !== s) return false
        p++
        return true
    }
    function list<T>(item: () => T): T[] {
        const items: T[] = []
        if (!take("}")) {
            do items.push(item())
            while (take(","))
            requireFit(take("}"), "expected }")
        }
        return items
    }
    function term(): Term {
        const head = tokens[p++]
        requireFit(head && /^[A-Za-z]\w*$/.test(head), "expected type")
        return { head, args: take("{") ? list(term) : undefined }
    }
    function bound(): Bound {
        let low: Term = { head: "Union", args: [] }, variable = term()
        requireFit(take("<:"), "a finite upper bound is needed")
        let high = term()
        if (take("<:")) [low, variable, high] = [variable, high, term()]
        requireFit(!variable.args && /^[A-Z]$/.test(variable.head), "expected one capital letter")
        return { v: variable.head, low, high }
    }
    const body = term(), bounds: Bound[] = []
    while (take("where")) bounds.unshift(...(take("{") ? list(bound) : [bound()]))
    requireFit(p === tokens.length && body.head === "Tuple" && body.args, "expected a tuple signature")
    const fixed = body.args.slice()
    const tail = fixed.at(-1)?.head === "Vararg" ? fixed.pop() : undefined
    requireFit(!tail || tail.args?.length === 1, "only Vararg{E} tails")
    return { fixed, tail: tail?.args?.[0], bounds, body }
}

type Slot = [letter: string, spend: number][]
type Row = { fixed: Slot[], tail?: Slot, label: string }
const invariant = ["Val", "Vector", "Type"]
function pinned(t: Term, v: string, inside = false): boolean {
    return t.args ? t.args.some(a => pinned(a, v, inside || invariant.includes(t.head))) : inside && t.head === v
}

function rows(source: string): Row[] {
    const { fixed, tail, bounds, body } = parse(source)
    const result: Row[] = [], env = new Map<string, number>(), cost = new Map<string, number>()
    let fuel = 200000
    function mask(t: Term): number {
        requireFit(--fuel > 0, "mask budget")
        if (t.head === "Union" && t.args) return t.args.reduce((m, a) => m | mask(a), 0)
        const i = atoms.indexOf(t.head)
        requireFit(!t.args && (i >= 0 || env.has(t.head)), `unsupported leaf or bound ${t.head}`)
        return i >= 0 ? 1 << i : env.get(t.head)!
    }
    function slot(t: Term): Slot {
        requireFit(--fuel > 0, "slot budget")
        if (t.head === "Union" && t.args) return t.args.flatMap(slot)
        if (invariant.includes(t.head) && t.args?.length === 1) {
            const x = name(mask(t.args[0]))
            return [[t.head === "Type" ? x : `${t.head}{${x}}()`, 0]]
        }
        const m = mask(t)
        return atoms.flatMap((a, i): Slot => m & (1 << i) ? [[`${a}(0)`, cost.get(t.head) ?? 0]] : [])
    }
    function bind(i: number) {
        requireFit(--fuel > 0 && result.length < 2048, "binding budget")
        if (i === bounds.length) {
            const label = [...env].map(([v, x]) => v + "=" + name(x)).join(" ")
            result.push({ fixed: fixed.map(slot), tail: tail && slot(tail), label })
            return
        }
        const { v, low, high } = bounds[i]
        requireFit(i < 12 && !env.has(v), "too many binders or shadowing")
        const min = mask(low), max = mask(high)
        const diagonal = !pinned(body, v) && single(min)
        for (let x = max; ; x = (x - 1) & max) {
            if (subset(min, x)) {
                env.set(v, x)
                cost.set(v, diagonal && !single(x) ? 1 << i : 0)
                bind(i + 1)
            }
            if (!x) break
        }
        env.delete(v)
        cost.delete(v)
    }
    // Validate even unreachable slots and bounds before expanding intervals.
    for (const { v, low, high } of bounds) {
        requireFit(!env.has(v), "shadowing")
        mask(low)
        mask(high)
        env.set(v, 0)
    }
    fixed.forEach(slot)
    if (tail) slot(tail)
    env.clear()
    bind(0)
    return result
}

// A set of possible rows after one prefix. A union keeps every matching arm.
// Once the fixed part ends the tail repeats at the same position.
type State = string[]
const start = (r: Row[]) => r.map((_, i) => `${i}/0/0`).sort()
function step(rows: Row[], states: State) {
    const edges = new Map<string, Set<string>>()
    let accept = false
    for (const state of states) {
        const [i, j, used] = state.split("/").map(Number), r = rows[i]
        const end = j === r.fixed.length
        if (end) accept = true
        for (const [letter, spend] of (end ? r.tail : r.fixed[j]) ?? []) {
            if (used & spend) continue
            if (!edges.has(letter)) edges.set(letter, new Set())
            edges.get(letter)!.add(`${i}/${end ? j : j + 1}/${used | spend}`)
        }
    }
    return { edges, accept }
}

type Node = { a: State, b: State, word: string[] }
export function fit(left: string, right: string, explain = false) {
    try {
        const A = rows(left), B = rows(right)
        const ids = new Map<string, number>(), nodes: Node[] = []
        let fuel = 200000
        function visit(a: State, b: State, word: string[]) {
            const key = a.join(",") + "|" + b.join(",")
            if (!ids.has(key)) {
                requireFit((fuel -= 1 + a.length + b.length) >= 0, "state budget")
                ids.set(key, nodes.length)
                nodes.push({ a, b, word })
            }
            return ids.get(key)!
        }
        visit(start(A), start(B), [])
        const proof: string[] = []
        if (explain) {
            proof.push("States are row / fixed slots consumed / spent bits (outer binder is bit 0).")
            for (const [side, rs] of [["A", A], ["B", B]] as const)
                rs.forEach((r, i) => proof.push(`${side}${i} ${r.label}`))
        }
        for (const [id, n] of nodes.entries()) {
            const a = step(A, n.a), b = step(B, n.b)
            if (explain) proof.push(`#${id} A[${n.a}] ${a.accept} B[${n.b}] ${b.accept}`)
            if (a.accept && !b.accept) {
                const witness = "(" + n.word.join(",") + (n.word.length === 1 ? "," : "") + ")"
                return { answer: "no", witness, reason: `A accepts and B rejects at #${id}`, proof }
            }
            for (const [x, next] of a.edges) {
                const to = visit([...next].sort(), [...(b.edges.get(x) ?? [])].sort(), [...n.word, x])
                if (explain) proof.push(`  ${x} -> #${to}`)
            }
        }
        return { answer: "yes", reason: `all ${nodes.length} reachable pairs preserve acceptance`, proof }
    } catch (e) {
        if (!(e instanceof RangeError)) throw e
        return { answer: "open", reason: e.message, proof: [] }
    }
}

if (import.meta.main) {
    const [a, b] = Bun.argv.slice(2)
    if (!a || !b) throw Error("Give two quoted tuple signatures.")
    const r = fit(a, b, true)
    console.log(r.answer, r.witness ?? "", r.reason)
    console.log(r.proof.join("\n"))
}
