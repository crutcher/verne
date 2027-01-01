# docs/rules/types.md (#3071): If `A <: B` and `B <: C`, then `A <: C`.
# Printed by tools/typescript/src/rules.ts; change its table.
A = Tuple{Type{Int}}
B = Tuple{Union{DataType,UnionAll}}
C = Union{Tuple{DataType},Tuple{UnionAll}}
println((A <: B, B <: C, A <: C))
