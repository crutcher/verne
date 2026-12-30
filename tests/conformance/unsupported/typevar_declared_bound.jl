# A `TypeVar` whose bound is a declared type name's wrapper (#1236): rc1 prints `T<:P`, and the open
# store's printer can't name a declared type name inside a bound yet. It printed `T<:({T} where T)`.
# Lifted by: #1236
struct P{T}
    x::T
end
println(TypeVar(:T, P))
