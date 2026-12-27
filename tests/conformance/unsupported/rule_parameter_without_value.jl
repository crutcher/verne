# docs/rules/types.md (#3071): A type parameter can be without a value in its own method.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2611
f(::Tuple{Vararg{T}}) where {T} = @isdefined(T)
println((f(()), f((1,))))
