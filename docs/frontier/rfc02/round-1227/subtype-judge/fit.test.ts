import { expect, test } from "bun:test"
import { fit } from "./fit.ts"
import { examples, missing } from "./pairs.ts"

const u = "Union{Int8,Int16}"
const quant = (s: string) => s + " where T<:" + u

test("empty products, empty unions and bottom under Val", () => {
    expect(fit("Tuple{}", "Tuple{Vararg{Union{}}}").answer).toBe("yes")
    expect(fit("Tuple{Union{}}", "Tuple{}").answer).toBe("yes")
    expect(fit("Tuple{Val{Union{}}}", "Tuple{Union{}}").witness).toBe("(Val{Union{}}(),)")
    expect(fit("Tuple{}", "Tuple{Int8}").witness).toBe("()")
})

test("the chosen arms count uses, even if the first arm spends a use", () => {
    const rhs = "Tuple{Union{T,Int16},T} where Int8<:T<:" + u
    expect(fit("Tuple{Int16,Int16}", rhs).answer).toBe("yes")
    expect(fit("Tuple{Int8,Int16}", rhs).answer).toBe("no")
    const inactive = quant("Tuple{Union{Val{T},Int16},T,T}")
    expect(fit("Tuple{Int16,Int8,Int16}", inactive).answer).toBe("yes")
})

test("invariant parameters compare entire masks including union order", () => {
    for (const c of ["Type", "Vector", "Val"]) {
        expect(fit(`Tuple{${c}{Int8}}`, `Tuple{${c}{${u}}}`).answer).toBe("no")
        expect(fit(`Tuple{${c}{Union{Int16,Int8}}}`, `Tuple{${c}{${u}}}`).answer).toBe("yes")
    }
})

test("dependent bounds in either notation distinguish the two orders", () => {
    const body = "Tuple{Val{T},Val{S}}"
    const outer = body + " where T<:S<:" + u + " where T<:" + u
    const inner = body + " where {T<:" + u + ",T<:S<:" + u + "}"
    expect(fit(outer, inner).answer).toBe("yes")
    expect(fit(inner, outer).answer).toBe("yes")
    expect(fit("Tuple{Val{Int8},Val{" + u + "}}", inner).answer).toBe("yes")
    expect(fit("Tuple{Val{" + u + "},Val{Int8}}", inner).answer).toBe("no")
})

test("the one-variable family has exact threshold n for fixed and unbounded length", () => {
    for (const n of [3, 4, 5]) for (const m of [n-1, n, -1]) {
        const { a, b } = missing(n, m)
        const r = fit(a, b)
        expect(r.answer).toBe(m === n-1 ? "yes" : "no")
        if (r.answer === "no") expect(r.witness!.split("Val{").length - 1).toBe(n)
    }
})

test("two variables can spend one use each before the third copy fails", () => {
    const b = `Tuple{Vararg{Union{T,S}}} where {Int8<:T<:${u},Int8<:S<:${u}}`
    expect(fit("Tuple{Vararg{Int16}}", b).witness).toBe("(Int16(0),Int16(0),Int16(0))")
    expect(fit("Tuple{Vararg{Int8}}", b).answer).toBe("yes")
    expect(fit("Tuple{Int16,Int16,Vararg{Int8}}", b).answer).toBe("no")
})

test("the diagonal accepts exactly constant words over primitive tags", () => {
    const rhs = quant("Tuple{Vararg{T}}")
    for (let n = 0; n <= 5; n++) for (let bits = 0; bits < 1 << n; bits++) {
        const xs = Array.from({ length: n }, (_, j) => bits & (1 << j) ? "Int8" : "Int16")
        expect(fit(`Tuple{${xs}}`, rhs).answer).toBe(new Set(xs).size <= 1 ? "yes" : "no")
    }
})

test("regressions and explicit open answers", () => {
    for (const {id, a, b} of examples()) {
        const expected = ["two-slots", "lower", "omit-3/2", "omit-4/3"].includes(id)
        expect(fit(a, b).answer).toBe(expected ? "yes" : "no")
    }
    for (const t of ["Tuple{Real}", "Tuple{T} where T", "Tuple{T} where T<:S",
        "Tuple{Vararg{Int8,N}}", "Tuple{Any} where Int8<:T<:Int16"]) {
        expect(fit(t, t).answer).toBe("open")
    }
})
