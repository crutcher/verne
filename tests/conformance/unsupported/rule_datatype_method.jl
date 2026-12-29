# docs/rules/types.md (#3071): `f(::DataType)` wins over `f(::Type{T}) where {T}`, but not when `T` has a bound.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2462
f(::Type{T}) where {T} = "any type"
f(::DataType) = "DataType"
f(::Type{T}) where {T<:Integer} = "integer type"
println((f(Float64), f(Int)))
