# docs/rules/calls.md (#3071): `Type{Int}` matches `Int`, but `Tuple{Type{Int}}` doesn't match the type of `(Int,)`.
# Printed by tools/typescript/src/rules.ts; change its table.
f(::Type{Int}) = "applies"
println((f(Int), typeof((Int,)) <: Tuple{Type{Int}}))
