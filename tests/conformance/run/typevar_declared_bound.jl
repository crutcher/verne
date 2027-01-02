# A `TypeVar` whose bound is a declared type name's wrapper (#1236).
struct P{T}
    x::T
end
println(TypeVar(:T, P))
