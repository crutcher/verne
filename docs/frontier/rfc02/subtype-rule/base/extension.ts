// Inherited follow-up rules. Keep the first six switches for comparison.
import { Cover, Stop, args, isWhere, tuple, type Tree, type World } from "./cover.ts"
const occurs = (t: Tree, pred: (op: string) => boolean): number =>
    +pred(t[0]) + args(t).reduce((n, x) => n + occurs(x, pred), 0)
const closed = (t: Tree) => !occurs(t, op => /^R[0-9]/.test(op))

// Exactly one occurrence as a length on a path of tuple slots. A
// parameter or another tail would require sharing a single length.
function independent(t: Tree, v: string): boolean {
    if (t[0] === "tail") return t[2]?.[0] === v
    return t[0] === tuple && args(t).some(p => independent(p, v))
}
function drop(t: Tree, v: string): Tree {
    if (t[0] === "tail" && t[2]?.[0] === v) return ["tail", t[1]]
    return [t[0], ...args(t).map(p => drop(p, v))]
}

export const rules = ["lengths","perArm","distribute","pinned","atomic","sameCount"]
export class Trial extends Cover {
    constructor(world: World, readonly enabled: string[], readonly filter = false) { super(world) }

    introduce(t: Tree, left: boolean): Tree {
        const v = "v" + t[0].slice(1)
        if (this.enabled.includes("lengths") && t[1][0] === "bottom" && t[2][0] === "Core.Any" &&
            occurs(t[3], op => op === v) === 1 && independent(t[3], v)) {
            this.note("independent length in a nested tuple")
            return drop(t[3], v)
        }
        return super.introduce(t, left)
    }

    include(a: Tree, b: Tree) {
        // Distribute the closed right goal over a left union. No right
        // variable introduced outside this choice may escape it.
        if (this.enabled.includes("perArm") && a[0] === "union" && isWhere(b) && closed(b)) {
            for (const x of args(a)) {
                this.note("fresh right binding per left arm " + JSON.stringify(x))
                this.include(x, b)
            }
            return
        }
        // A binder used only as a direct invariant parameter on both
        // arms can move inside the union without changing diagonality.
        if (this.enabled.includes("distribute") && isWhere(b) && b[3][0] === "union" && closed(b)) {
            const v = "v" + b[0].slice(1)
            const arms = args(b[3])
            if (arms.every(t => this.world.has(t[0]) && t[0] !== tuple &&
                    args(t).some(p => p[0] === v))) {
                this.note("distribute invariant binder")
                return this.include(a, ["union", ...arms.map((x): Tree => [b[0], b[1], b[2], x])])
            }
        }
        const r = this.bound.get(b[0])
        if (this.enabled.includes("pinned") && b[0].startsWith("R") && r && !r.diagonal) {
            // The isolated-slot filter may admit extra proposals. The
            // whole-word check below always requires the actual pin.
            if (this.filter && !r.value) return
            if (r.value && this.world.has(r.value[0])) {
                this.note("ordinary use of earlier pin " + b[0])
                return this.include(a, r.value)
            }
        }
        return super.include(a,b)
    }

    pin(a: Tree, b: Tree) {
        const r = this.bound.get(b[0])
        // A concrete parameterless tag cannot be split between nominal arms.
        if (this.enabled.includes("atomic") && b[0].startsWith("R") && r && !r.value &&
            a.length === 1 && this.world.get(a[0])?.abstract === false && a[0] !== tuple &&
            r.upper[0] === "union" && !occurs(r.upper, op => op !== "union" && !this.world.has(op))) {
            this.note("check atomic pin " + b[0] + " = " + a[0])
            this.include(a, r.upper)
            r.value = a
            return
        }
        return super.pin(a,b)
    }

    product(a: Tree, b: Tree) {
        const x = args(a).at(-1), y = args(b).at(-1)
        if (this.enabled.includes("sameCount") && a.length === b.length && x?.[0] === "tail" &&
            y?.[0] === "tail" && x[2]?.[0].startsWith("L") && y[2]?.[0].startsWith("R") &&
            closed(y[1])) {
            super.product([tuple, ...args(a).slice(0,-1)], [tuple, ...args(b).slice(0,-1)])
            if (this.bound.get(y[2][0])?.value?.[0] === x[2][0]) {
                this.note("both counts forced to " + x[2][0])
                return this.include(x[1], y[1])
            }
        }
        return super.product(a,b)
    }
}

// A ground object with a rigid nominal head can only take a
// selector with that head. Keep a choice only for a success. If more
// than one arm fits, a later clash is inconclusive.
function selectorHead(t: Tree): string {
    while (isWhere(t)) t = t[3]
    return t[0]
}
function leaves(t: Tree): Tree[] {
    return t[0] === "union" ? args(t).flatMap(leaves) : [t]
}
export class Wide extends Trial {
    choice = false
    constructor(world: World, filter = false) { super(world,rules,filter) }

    alternative(a: Tree, b: Tree) {
        if (a[0] === "object" && b[0] === "union") {
            const head = selectorHead(a[1])
            const arms = leaves(b)
            const rigid = (h: string) => h !== tuple && this.world.has(h)
            if (rigid(head) && arms.every(t => t[0] === "type" && rigid(selectorHead(t[1])))) {
                const possible = arms.filter(t => selectorHead(t[1]) === head)
                if (!possible.length) throw new Stop("clash",head+" misses all selector heads")
                // A whole family with the same head can still admit a
                // different spelling. Only force an exact rigid match.
                if (a[1][0] === head) {
                    const direct = possible.filter(t => t[1][0] === head)
                    for (const arm of direct) {
                        const saved = new Map([...this.bound].map(([n,c]) => [n,{...c}]))
                        const len = this.trace.length
                        try {
                            if (possible.length > 1) this.choice = true
                            this.note("choose selector " + head)
                            this.include(a,arm)
                            return
                        } catch (e) {
                            if (!(e instanceof Stop)) throw e
                            this.bound = saved
                            this.trace.length = len
                        }
                    }
                }
                throw new Stop("open","alternative selector")
            }
        }
        super.alternative(a,b)
    }

    include(a: Tree, b: Tree): void {
        // One actual element under a length parameter uses its own
        // bound once. Check and share the count with the other slots.
        if (a[0] === tuple && a.length === 2 && isWhere(b) && b[1][0] === "bottom" &&
            b[3][0] === tuple && b[3].length === 2) {
            const v = "v"+b[0].slice(1), tail = b[3][1] as Tree
            const count = tail[2]
            if (tail[0] === "tail" && tail[1][0] === v && count && this.bound.has(count[0])) {
                this.note("one element, choose its upper bound")
                this.pin(["=Int64:1"],count)
                return this.include(a[1],b[2])
            }
        }
        super.include(a,b)
    }
}
