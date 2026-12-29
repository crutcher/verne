// A sufficient proof of inclusion, or an obstruction. An obstruction is
// only a no certificate when the caller supplies an actual accepted word.
export type Tree = [string, ...Tree[]]
export type Parent = { abstract: boolean, parent: Tree }
export type World = Map<string, Parent>
export type Check = { status: "cover" | "clash" | "open", trace: string[] }
export const tuple = "Core.Tuple", top = "Core.Any"
export const isWhere = (t: Tree) => /^w[0-9]+$/.test(t[0])
export const args = (t: Tree) => t.slice(1) as Tree[]
export const equal = (a: Tree, b: Tree): boolean => a.length === b.length && a[0] === b[0] &&
    args(a).every((p, i) => equal(p, b[i+1] as Tree))
const exists = (t: Tree, f: (t: Tree) => boolean): boolean => f(t) || args(t).some(x => exists(x, f))
const fmt = (a: Tree): string => a[0] + (a.length === 1 ? "" : "{" + args(a).map(fmt).join(",") + "}")

// Outer variable references survive descent into a nested where. Each
// introduction gets a fresh symbol, even on different visits to a tail.
export function replace(t: Tree, v: string, x: Tree): Tree {
    if (t[0] === v) return x
    if (isWhere(t) && "v"+t[0].slice(1) === v) return t
    return t.length === 1 ? t : [t[0], ...args(t).map(p => replace(p, v, x))]
}

// Traverse the template once. In particular, never walk inside an
// actual while replacing the next formal. Its own binders are private.
export function instantiate(template: Tree, actuals: Tree[]): Tree {
    const id = template[0]
    if (/^v[0-9]+$/.test(id)) return actuals[Number(id.slice(1))-1] ?? template
    return [id, ...args(template).map(p => instantiate(p,actuals))]
}

export function occurrences(t: Tree, v: string, under = "slot"): string[] {
    if (t[0] === v) return [under]
    if (isWhere(t)) return [...occurrences(t[1], v, "bound"), ...occurrences(t[2], v, "bound"),
        ...occurrences(t[3], v, under)]
    if (t[0] === "tail") return [...occurrences(t[1], v, "repeat"),
        ...t[2] ? occurrences(t[2], v, "length") : []]
    const mode = [tuple, "union"].includes(t[0]) ? under : "pin"
    return args(t).flatMap(p => occurrences(p, v, mode))
}

function eraseLength(t: Tree, v: string): Tree {
    if (t[0] === "tail" && t[2]?.[0] === v) return ["tail", t[1]]
    return [t[0], ...args(t).map(p => eraseLength(p, v))]
}

type Binding = { upper: Tree, diagonal: boolean, value?: Tree }
export class Stop {
    constructor(readonly status: "open" | "clash", readonly message: string) {}
}
function open(message: string): never { throw new Stop("open", message) }
function clash(message: string): never { throw new Stop("clash", message) }

export class Cover {
    trace: string[] = []
    bound = new Map<string, Binding>()
    constructor(readonly world: World, readonly omit = "") {}
    note(s: string) { this.trace.push(s) }
    use(rule: string) { if (this.omit.split(",").includes(rule)) open("disabled " + rule) }

    check(a: Tree, b: Tree): Check {
        try {
            const opaque = (x: Tree) => x[0].startsWith("opaque:")
            if (exists(a, opaque) || exists(b, opaque)) open("opaque parameter")
            this.include(a, b)
            return { status: "cover", trace: this.trace }
        } catch (e) {
            if (!(e instanceof Stop)) throw e
            return { status: e.status, trace: [...this.trace, e.message] }
        }
    }

    // Dropping a left restriction is safe for positive covers only.
    // A right single use takes the upper bound. An invariant use is
    // fixed by the parameter found on the projected parent.
    introduce(t: Tree, left: boolean): Tree {
        const [, lo, hi, body] = t
        const v = "v" + t[0].slice(1), uses = occurrences(body, v)
        if (lo[0] !== "bottom") open("lower bound")
        let core = body
        while (isWhere(core)) core = core[3]
        // Length erasure does not commute with invariant constructors.
        const last = core.at(-1) as Tree
        if (uses.length === 1 && uses[0] === "length" && hi[0] === top &&
            core[0] === tuple && last[0] === "tail" && last[2]?.[0] === v) {
            this.use("length")
            this.note("choose independent length from the argument count")
            return eraseLength(body, v)
        }
        if (!left && uses.length === 1 && uses[0] === "slot") {
            this.use("single")
            this.note("one use, choose " + fmt(hi))
            return replace(body, v, hi)
        }
        // Every instance of a kind is a type. In the unconstrained
        // selector family choose the object itself, separately per call.
        if (!left && body[0] === "type" && body[1][0] === v && hi[0] === top && !this.omit.split(",").includes("kind")) {
            this.use("selector")
            this.note("Type family, choose the actual type object")
            return ["Core.AnyType"]
        }
        const diagonal = uses.length >= 2 && core[0] === tuple &&
            args(core).filter(x => x[0] === v).length === uses.length
        if (!left && !diagonal && !uses.includes("pin")) open("nonlocal constraint")
        this.use(diagonal ? "diagonal" : "parameter")
        const id = (left ? "L" : "R") + this.bound.size
        this.bound.set(id, { upper: hi, diagonal })
        this.note((left ? "arbitrary " : "solve ") + id + " below " + fmt(hi) + (diagonal ? " diagonal" : ""))
        return replace(body, v, [id])
    }

    project(a: Tree, name: string): Tree {
        let p = a
        while (p[0] !== name) {
            const info = this.world.get(p[0])
            if (!info || !this.world.has(name)) open("unknown nominal head")
            if (p[0] === top) clash(fmt(a) + " has no parent " + name)
            this.use("parent")
            const parent = instantiate(info.parent,args(p))
            if (exists(parent, x => x[0].startsWith("opaque:"))) open("opaque parent")
            this.note(p[0] + " extends " + fmt(parent))
            p = parent
        }
        return p
    }

    pin(a: Tree, b: Tree) {
        if (equal(a, b)) return this.note("equal " + fmt(a))
        const r = this.bound.get(b[0])
        if (r && b[0].startsWith("R")) {
            if (r.value) return this.pin(a, r.value)
            this.note("force " + b[0] + " = " + fmt(a))
            if (r.upper[0] !== top) {
                try { this.include(a, r.upper) }
                catch (e) {
                    // A type argument can be covered by several arms
                    // jointly. Failure of one-arm coverage is inconclusive.
                    if (e instanceof Stop && (exists(r.upper, p => p[0] === "union") ||
                        exists(a, p => isWhere(p) || p[0] === "union")))
                        open("bound needs joint coverage")
                    throw e
                }
            }
            r.value = a
            return
        }
        // Only separate parameters by rigid nominal names or plain
        // integers/booleans. Other spellings may denote the same type.
        if (this.world.has(a[0]) && this.world.has(b[0]) && a[0] !== b[0])
            clash("unequal heads " + a[0] + " and " + b[0])
        if (/^=(Int64|Bool):/.test(a[0]) && /^=(Int64|Bool):/.test(b[0]))
            clash("different constants " + a[0] + " and " + b[0])
        if (a[0] === "bottom" && this.world.has(b[0]) || b[0] === "bottom" && this.world.has(a[0]))
            clash("bottom versus a named type")
        if (a[0] === b[0] && this.world.has(a[0]) && a[0] !== tuple && a.length === b.length) {
            args(a).forEach((x, i) => this.pin(x, b[i+1] as Tree))
            return
        }
        open("invariant equality " + fmt(a) + " vs " + fmt(b))
    }

    // Each side may choose its own union arms. Shared right assignments
    // across arms would need a correlated proof. Decline that case.
    alternative(a: Tree, b: Tree) {
        this.use("union")
        if (exists(b, p => /^R[0-9]+$/.test(p[0]))) {
            // Ignoring parameters enlarges every arm. Missing the heads
            // alone excludes a ground value even with shared variables.
            this.use("heads")
            const roots = (t: Tree): string[] => isWhere(t) ? roots(t[3]) :
                t[0] === "union" ? args(t).flatMap(roots) : [t[0]]
            const names = roots(b)
            if (this.world.get(a[0])?.abstract === false && names.every(n => this.world.has(n))) {
                const chain: string[] = []
                let p = a[0]
                while (p !== top) {
                    chain.push(p)
                    p = this.world.get(p)?.parent[0] ?? open("parent chain")
                }
                if (!names.some(n => n === top || chain.includes(n)))
                    clash(chain.join(" < ") + " misses every head " + names.join(","))
            }
            open("shared variable under union")
        }
        if (a[0] === "union") {
            for (const x of args(a)) {
                this.note("cover left arm " + fmt(x))
                this.include(x, b)
            }
            return
        }
        const failures: string[] = []
        let unknown = false
        for (const x of args(b)) {
            const pos = this.trace.length
            try {
                this.note("right arm " + fmt(x))
                this.include(a, x)
                return
            } catch (e) {
                if (!(e instanceof Stop)) throw e
                unknown ||= e.status === "open"
                failures.push(this.trace.splice(pos).concat(e.message).join(" / "))
            }
        }
        throw new Stop(unknown ? "open" : "clash", failures.join(" AND "))
    }

    product(a: Tree, b: Tree) {
        const split = (t: Tree) => {
            const fixed = args(t)
            const tail = fixed.at(-1)?.[0] === "tail" ? fixed.pop() : undefined
            if (tail) this.use("tail")
            if (tail?.[2]?.[0].startsWith("=Int64:")) {
                const count = Number(tail[2][0].slice(7))
                if (count < 0 || count > 128) open("length budget")
                fixed.push(...Array(count).fill(tail[1]))
                return { fixed }
            }
            return { fixed, tail }
        }
        const x = split(a), y = split(b), n = x.fixed.length, m = y.fixed.length
        this.note("length " + n + (x.tail ? "+" : "") + " into " + m + (y.tail ? "+" : ""))
        if (n < m || (!y.tail && (n !== m || x.tail))) clash("arity")
        for (let i = 0; i < n; i++) {
            this.note("slot " + i)
            this.include(x.fixed[i], y.fixed[i] ?? y.tail![1])
        }
        if (y.tail?.[2]) {
            if (x.tail) open("shared tail length")
            const count = this.bound.get(y.tail[2][0])?.value
            if (!count) open("unresolved length")
            this.pin(["=Int64:" + (n-m)], count)
        }
        if (x.tail && y.tail) {
            if (exists(y.tail[1], p => /^R[0-9]+$/.test(p[0]))) open("shared tail binding")
            this.note("repeat independent element cover")
            this.include(x.tail[1], y.tail[1])
        }
    }

    include(a: Tree, b: Tree): void {
        if (b[0] === top || a[0] === "bottom" || equal(a, b)) return this.note(
            b[0] === top ? "top" : a[0] === "bottom" ? "bottom" : "identical " + fmt(a))
        if (isWhere(a)) return this.include(this.introduce(a, true), b)
        if (isWhere(b)) return this.include(a, this.introduce(b, false))
        const r = this.bound.get(b[0]), l = this.bound.get(a[0])
        if (r && b[0].startsWith("R")) {
            if (!r.diagonal) open("non-invariant use of projected variable")
            if (a[0] === "object") a = a[2]
            if (!l?.diagonal && (this.world.get(a[0])?.abstract !== false || a[0] === tuple))
                open("diagonal needs a fixed tag")
            return this.pin(a, b)
        }
        if (l && a[0].startsWith("L")) {
            this.note(a[0] + " via upper bound")
            return this.include(l.upper, b)
        }
        if (a[0] === "union" || b[0] === "union") return this.alternative(a, b)
        if (b[0] === "type") {
            this.use("selector")
            if (a[0] === "object" || a[0] === "type") return this.pin(a[1], b[1])
            if (this.world.has(a[0]) && a[0] !== top && !this.world.get(a[0])!.abstract) {
                if (this.world.get(a[0])!.parent[0] === "Core.AnyType") open("type representation")
                clash("ordinary tag cannot be a type object")
            }
            open("kind to selector")
        }
        if (a[0] === "object") return this.include(a[2], b)
        if (a[0] === "type") open("selector to kind")
        if (a[0] === tuple && b[0] === tuple) return this.product(a, b)
        const p = this.project(a, b[0])
        if (p.length !== b.length) open("different parameter counts")
        args(p).forEach((arg, i) => this.pin(arg, b[i+1] as Tree))
        this.note("nominal " + b[0])
    }
}
