# `f(P)` with `f(::Type{P})`: dispatching an open type (`P`, a `UnionAll`) against `Type{P}` isn't
# supported yet (#1503): refused, R1594.
# Lifted by: #1503
struct P{T}
    x::T
end
f(::Type{P}) = 7
println(1)
println(f(P))
