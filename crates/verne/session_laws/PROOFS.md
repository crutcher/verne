# session_laws: proof ledger

What `session_laws` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `session_laws.unused-sum` | the binary's session of `f(x::Int64) = (x + 1; x)` and `f(1)` has the same effects, report and status with the pass that drops unused sums of `Int64`s, and the pass drops one there (#4391) | proved: `same-run` | `prelude_laws.base-is` |
| `session_laws.marks` | every function ends and never panics: the crate has none | proved: `marks` | |
