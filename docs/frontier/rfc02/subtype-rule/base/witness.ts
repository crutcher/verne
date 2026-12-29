// This search runs only over candidate calls. A hit on the chosen arm
// must still replay in both orders. A symbolically successful proposal
// never becomes a proof of inclusion.
import { args, occurrences, Stop, replace, top, tuple, type Tree } from "./cover.ts"
import { Wide } from "./extension.ts"

// Keep the reflected question intact. These Char spellings are literal
// single ASCII characters with no escapes.
export function literals(t: Tree): Tree {
    if (/^opaque:Char:'[a-zA-Z0-9]'$/.test(t[0])) return ["=" + t[0].slice(7)]
    return t.length === 1 ? t : [t[0], ...args(t).map(literals)]
}

const mentionsChoice = (t: Tree): boolean =>
    /^R\d+$/.test(t[0]) || args(t).some(mentionsChoice)

export class Witness extends Wide {
    // For Vararg{T} alone, try the concrete tag of the first element
    // and require the same tag afterwards. An empty tail permits Int.
    introduce(t: Tree, left: boolean): Tree {
        const v = "v" + t[0].slice(1)
        const body = t[3], tail = body.at(-1) as Tree
        if (!left && t[1][0] === "bottom" && t[2][0] === top &&
            body[0] === tuple && tail[0] === "tail" && tail[1][0] === v &&
            occurrences(body, v).length === 1) {
            const id = "R" + this.bound.size
            this.note("share a single tag for the tail " + id)
            this.bound.set(id, {upper:t[2], diagonal:true})
            return replace(body,v,[id])
        }
        return super.introduce(t,left)
    }

    // Each arm gets a private copy of the current choices. A success
    // commits its pins for later slots. Missing a later slot need not
    // mean failure of all the other possible choices.
    alternative(a: Tree, b: Tree) {
        if (a[0] === "union" || b[0] !== "union" || !mentionsChoice(b))
            return super.alternative(a,b)
        const before = this.bound, length = this.trace.length
        const choice = this.choice, failures: string[] = []
        let unknown = false
        for (const arm of args(b)) {
            this.bound = new Map([...before].map(([id,v]) => [id,{...v}]))
            try {
                this.note("try arm " + arm[0])
                this.include(a,arm)
                this.choice = true
                return
            } catch (e) {
                if (!(e instanceof Stop)) throw e
                unknown ||= this.choice || e.status === "open"
                failures.push(this.trace.splice(length).concat(e.message).join(" / "))
                this.choice = choice
                this.bound = before
            }
        }
        if (unknown) return super.alternative(a,b)
        throw new Stop("clash", failures.join(" AND "))
    }
}
