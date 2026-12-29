// Compile a sufficient cover to an AnTT term. There is no success
// flag in the theorem. Every projection, union arm, bound proof and
// repeated slot has to typecheck at the two translated signatures.
import { args, equal, instantiate, isWhere, occurrences, replace, top, tuple,
    type Tree, type World } from "./cover.ts"
import { literals } from "./witness.ts"

const wider = process.env.WIDER === "1"

class Outside extends Error {}
function skip(s: string): never { throw new Outside(s) }
const varOf = (t: Tree) => "v" + t[0].slice(1)
const list = (xs: string[]) => xs.length ? "[ " + xs.join(", ") + " ]" : "[]"
type Choice = { value?: Tree, upper: Tree, needs: boolean }
type Left = { proof: string, upper: Tree, needs: boolean }
type Names = Map<string, string>
const names = new Map<string,number>()
function symbol(s: string) {
    if (!names.has(s)) names.set(s,names.size+1)
    return names.get(s)!
}
export function legend() {
    return [...names].map(([s,k]) => k+"\t"+s+"\n").join("")
}

// A restriction on the right is safe even when only some lengths
// would require it. On the left retain it only for mandatory uses.
// Top-level invariant occurrences disable the restriction on both.
function diagonal(t: Tree, rhs: boolean) {
    const v = varOf(t), uses = occurrences(t[3],v)
    if (uses.includes("pin")) return false
    if (rhs) return uses.includes("repeat") || uses.length > 1
    let body = t[3]
    while (isWhere(body)) body = body[3]
    return body[0] === tuple && args(body).filter(x => x[0] === v).length > 1
}
function parts(t: Tree) {
    const fixed = args(t)
    const tail = fixed.at(-1)?.[0] === "tail" ? fixed.pop() : undefined
    return {fixed, tail}
}

class Term {
    next = 0
    counts = new Map<string,string>()
    left = new Map<string,Left>()
    right = new Map<string,Choice>()
    premises = new Map<string,string>()
    constructor(readonly world: World) {}
    fresh() { return "z" + this.next++ }

    // Only ground nominal declarations, declared parents, and finality
    // of nonabstract nominal heads enter the context as premises.
    assume(type: string) {
        if (!this.premises.has(type)) this.premises.set(type,"p"+this.premises.size)
        return this.premises.get(type)!
    }

    // In an invariant code, names of local binders are relative to
    // this code, independent of binders outside it.
    code(t: Tree, env: Names = new Map(), depth = 0): string {
        const h = t[0]
        if (env.has(h)) return env.get(h)!
        if (this.counts.has(h)) return this.counts.get(h)!
        if (this.left.has(h)) return this.left.get(h)!.proof+".0"
        if (this.right.has(h)) return this.code(this.right.get(h)!.value ?? skip("unsolved "+h))
        if (/^v\d+$/.test(h)) skip("free "+h)
        if (/^=Int64:\d+$/.test(h)) return "(w.rank "+h.slice(7)+")"
        if (h.startsWith("opaque:")) skip("opaque parameter")
        const sub = (u: Tree) => this.code(u,env,depth)
        if (isWhere(t)) {
            const e = new Map(env).set(varOf(t),"(w.mk "+symbol("bound "+depth)+" [])")
            return "(w.mk "+symbol("quantifier")+" "+list([sub(t[1]),sub(t[2]),this.code(t[3],e,depth+1)])+")"
        }
        return "(w.mk "+symbol(h)+" "+list(args(t).map(sub))+")"
    }

    // This translation never reads a proposed solution when stating
    // the two original signatures. Only bound names are in env then.
    lang(t: Tree, rhs: boolean, word = false, env: Names = new Map()): string {
        const h = t[0]
        const sub = (a: Tree) => this.lang(a,rhs,false,env)
        if (isWhere(t)) {
            if (t[1][0] !== "bottom") skip("nonempty lower bound")
            const v = this.fresh()
            const guard = this.guard(t[2],diagonal(t,rhs),v,env)
            const body = this.lang(t[3],rhs,word,new Map(env).set(varOf(t),v))
            return "(Bind (λ "+v+". "+guard+") (λ "+v+". "+body+"))"
        }
        if (h === tuple) {
            const {fixed,tail} = parts(t)
            let r = !tail ? "Done" : tail[2] ?
                "(Sized w "+this.code(tail[2],env)+" "+sub(tail[1])+")" : "(All "+sub(tail[1])+")"
            for (const x of fixed.reverse()) r = "(Next "+sub(x)+" "+r+")"
            return word ? r : "(Nested "+r+")"
        }
        if (word) skip("outer constructor "+h)
        if (h === top) return "AnyP"
        if (h === "union") return "(Alt "+sub(t[1])+" "+sub(t[2])+")"
        if (h === "type") return "(Object "+this.code(t[1],env)+")"
        if (!this.world.has(h) && !env.has(h) && !this.left.has(h) && !this.right.has(h))
            skip("unsupported slot "+h)
        return "(w.has "+this.code(t,env)+")"
    }
    guard(upper: Tree, needs: boolean, v: string, env: Names) {
        const g = upper[0] === top ? "Unit {0}" :
            "Into (w.has "+v+") "+this.lang(upper,true,false,env)
        return needs ? "("+g+" × Final w "+v+")" : g
    }

    // A projected formal is forced to the entire actual parameter.
    // Do not destructure a locally bound variable as an outer unknown.
    pin(a: Tree,b: Tree): void {
        const r = this.right.get(b[0])
        if (r) {
            if (r.value && !equal(a,r.value)) skip("two witnesses needed")
            r.value = a
            return
        }
        if (isWhere(a) && isWhere(b)) {
            const v: Tree = ["local"+this.next++]
            this.pin(a[1],b[1])
            this.pin(a[2],b[2])
            this.pin(replace(a[3],varOf(a),v),replace(b[3],varOf(b),v))
            return
        }
        if (a[0] !== b[0] || a.length !== b.length) skip("invariant mismatch")
        args(a).forEach((x,i) => this.pin(x,b[i+1] as Tree))
    }

    // Every edge in this proof is quantified over the declaration's
    // parameters. The particular argument list is supplied at the use.
    parent(a: Tree, h: string, x: string) {
        const p = this.world.get(a[0])
        if (!p || a[0] === top || a[0] === tuple) skip("no parent of "+a[0])
        const pars = args(a).map((_,i) => "v"+(i+1))
        const env = new Map(pars.map(n => [n,n]))
        const generic: Tree = [a[0], ...pars.map((n):Tree => [n])]
        const edge = (pars.length ? "("+pars.join(" ")+" : ℕ) → " : "")+
            "Into "+this.lang(generic,false,false,env)+" "+this.lang(p.parent,false,false,env)
        const call = [this.assume(edge),...args(a).map(t => this.code(t)),x,h]
        return {t:instantiate(p.parent,args(a)),h:"("+call.join(" ")+")"}
    }

    final(a: Tree) {
        const l = this.left.get(a[0])
        if (l?.needs) return l.proof+".1.1"
        if (this.world.get(a[0])?.abstract !== false || a[0] === tuple || a.length > 1)
            skip("no concrete evidence")
        return this.assume("Final w "+this.code(a))
    }
    bound(a: Tree,c: Choice) {
        let bound = "tt"
        if (c.upper[0] !== top) {
            const x = this.fresh(), h = this.fresh()
            let start = h
            if (a[0] === tuple && a.length === 1) {
                const empty = this.assume("Into (w.has "+this.code(a)+") (Nested Done)")
                start = "("+empty+" "+x+" "+h+")"
            } else if (!this.world.has(a[0]) && !this.left.has(a[0])) skip("uninterpreted bound")
            bound = "(λ "+x+" "+h+". "+this.visit(a,c.upper,x,start)+")"
        }
        return c.needs ? "("+bound+", "+this.final(a)+")" : bound
    }

    // Compile each closed expression with names starting at zero. The
    // outer number of binders can differ. Keep the two different tests
    // for repeated uses. AnTT checks the identity map at the actual types.
    sameLocal(a: Tree, b: Tree, word: boolean) {
        try {
            return new Term(this.world).lang(a,false,word) === new Term(this.world).lang(b,true,word)
        } catch (e) {
            if (e instanceof Outside) return false
            throw e
        }
    }

    visit(a: Tree,b: Tree,x: string,h: string,word = false): string {
        if (!word && b[0] === top) return "tt"
        if (wider && isWhere(a) && isWhere(b) && this.sameLocal(a,b,word)) return h
        if (equal(a,b) && this.lang(a,false,word) === this.lang(b,true,word)) return h
        if (isWhere(a)) {
            const v = this.fresh()
            this.left.set(v,{proof:h,upper:a[2],needs:diagonal(a,false)})
            return this.visit(replace(a[3],varOf(a),[v]),b,x,h+".2",word)
        }
        if (a[0] === "union") {
            const i = this.fresh(), j = this.fresh()
            const p = this.visit(a[1],b,x,i), q = this.visit(a[2],b,x,j)
            return "(split "+h+" (λ "+i+". "+p+") (λ "+j+". "+q+"))"
        }
        if (isWhere(b)) {
            const v = this.fresh()
            this.right.set(v,{upper:b[2],needs:diagonal(b,true)})
            const body = this.visit(a,replace(b[3],varOf(b),[v]),x,h,word)
            const c = this.right.get(v)!
            const value: Tree = c.value ?? (c.upper[0] === top && !c.needs ? ["Core.Int64"] : skip("unresolved bound"))
            return "("+this.code(value)+", "+this.bound(value,c)+", "+body+")"
        }
        if (b[0] === "union") {
            const saved = new Map([...this.right].map(([n,c])=>[n,{...c}]))
            const previous = new Map(this.premises)
            try { return "(inl "+this.visit(a,b[1],x,h)+")" }
            catch (e) {
                if (!(e instanceof Outside)) throw e
                this.right = saved
                this.premises = previous
                return "(inr "+this.visit(a,b[2],x,h)+")"
            }
        }
        if (this.right.has(b[0])) {
            const c = this.right.get(b[0])!
            if (!c.value && !c.needs && c.upper[0] === top) c.value = [top]
            if (!c.value) c.value = a
            if (equal(c.value,a) && (this.left.has(a[0]) || this.world.has(a[0]) && ![tuple,top].includes(a[0]))) return h
            if (c.value[0] === top && this.world.has(a[0]) && a[0] !== top) {
                const any = this.assume("(x : Arg) → w.has "+this.code([top])+" x")
                return "("+any+" "+x+")"
            }
            skip("shared ordinary variable")
        }
        const l = this.left.get(a[0])
        if (l) {
            if (l.upper[0] === top) skip("arbitrary left variable")
            const use = "("+l.proof+".1"+(l.needs ? ".0" : "")+" "+x+" "+h+")"
            return this.visit(l.upper,b,x,use)
        }
        if (a[0] === tuple && b[0] === tuple) {
            if (word) return this.product(a,b,x,h)
            return "("+h+".0, "+h+".1, "+this.product(a,b,h+".0",h+".2")+")"
        }
        if (a[0] === "type" && b[0] === "type") { this.pin(a[1],b[1]); return h }
        if (!this.world.has(b[0]) || !this.world.has(a[0]) || a[0] === tuple || b[0] === tuple)
            skip("different shapes")
        if (a[0] !== b[0]) {
            const p = this.parent(a,h,x)
            if (p.t[0] === top) skip("unrelated heads")
            return this.visit(p.t,b,x,p.h)
        }
        this.pin(a,b)
        return h
    }

    product(a: Tree,b: Tree,xs: string,h: string) {
        const s = parts(a), t = parts(b)
        if (s.fixed.length < t.fixed.length || !t.tail && (s.tail || s.fixed.length !== t.fixed.length))
            skip("different lengths")
        const prefixes = s.fixed.map((_,i) => h+".4".repeat(i))
        const words = [xs,...prefixes.map(p=>p+".1")]
        const last = h+".4".repeat(s.fixed.length)
        const n = s.fixed.length - t.fixed.length
        const e = t.tail?.[1] as Tree | undefined
        let measured = false
        if (t.tail?.[2]) {
            if (s.tail?.[2] && n === 0) this.pin(s.tail[2],t.tail[2])
            else if (!s.tail && n === 1) this.pin(["=Int64:1"],t.tail[2])
            else if (!s.tail && this.right.has(t.tail[2][0]) && !this.right.get(t.tail[2][0])!.value) {
                const count = this.fresh()
                this.counts.set(count,"(w.rank (size "+words[t.fixed.length]+"))")
                this.pin([count],t.tail[2])
                measured = true
            }
            else skip("unresolved count")
        }
        // Establish invariant choices outside a union before its arms.
        const proofs: string[] = []
        const order = s.fixed.map((_,i) => i).sort((i,j) =>
            Number(s.fixed[i][0] === "union")-Number(s.fixed[j][0] === "union"))
        for (const i of order) {
            const p = prefixes[i]
            proofs[i] = this.visit(s.fixed[i],t.fixed[i] ?? e!,p+".0",p+".3")
        }
        let r = last
        if (e) {
            // No element fixes a choice. Int meets the finality guard
            // even if the right side also admits longer lists.
            const c = this.right.get(e[0])
            if (wider && !s.tail && !n && c && !c.value && c.upper[0] === top)
                c.value = ["Core.Int64"]
            const elem = this.lang(e,true)
            if (s.tail) {
                const arg = this.fresh(), hyp = this.fresh()
                const f = "(λ "+arg+" "+hyp+". "+this.visit(s.tail[1],e,arg,hyp)+")"
                r = "(each "+this.lang(s.tail[1],false)+" "+elem+" "+f+" "+words.at(-1)+" "+last+(s.tail[2] ? ".1" : "")+")"
            } else r = "(stop "+elem+" "+words.at(-1)+" "+last+")"
            for (let i=s.fixed.length-1;i>=t.fixed.length;i--) {
                const p = prefixes[i]
                r = "(push "+elem+" "+words[i]+" "+p+".0 "+p+".1 "+p+".2 "+proofs[i]+" "+r+")"
            }
            if (t.tail![2]) {
                const p = prefixes.at(-1)
                const len = measured ? "refl" : s.tail ? last+".0" :
                    "(ap w.rank (one "+words.at(-2)+" "+p+".0 "+p+".1 "+p+".2 "+last+"))"
                r = "("+len+", "+r+")"
            }
        }
        for (let i=t.fixed.length-1;i>=0;i--) {
            const p = prefixes[i]
            r = "("+p+".0, "+p+".1, "+p+".2, "+proofs[i]+", "+r+")"
        }
        return r
    }

    theorem(id: string,a: Tree,b: Tree) {
        const left = this.lang(a,false,true), right = this.lang(b,true,true)
        const proof = this.visit(a,b,"xs","h",true)
        const ctx = [...this.premises].map(([type,p]) => "("+p+" : "+type+")")
        return "pub "+id+" : (w : World) "+ctx.join("\n  ")+" →\n  Sub "+left+"\n      "+right+
            "\n"+id+" w "+[...this.premises.values()].join(" ")+" xs h =\n  "+proof+"\n"
    }
}

export function certify(world: World, id: string, a: Tree, b: Tree) {
    if (wider) { a = literals(a); b = literals(b) }
    try { return { theorem: new Term(world).theorem(id,a,b) } }
    catch(e) {
        if (e instanceof Outside) return { issue:e.message }
        throw e
    }
}
