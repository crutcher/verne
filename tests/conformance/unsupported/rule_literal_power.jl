# docs/rules/calls.md (#3071): `x^2` calls another function than `x^n` with `n = 2`.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2082, #2358
struct P end
Base.:^(::P, n::Int) = "ordinary"
Base.literal_pow(::typeof(^), ::P, ::Val{n}) where {n} = "literal"
n = 2
println((P()^n, P()^2))
