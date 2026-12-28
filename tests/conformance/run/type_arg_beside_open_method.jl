# Calls whose argument is a type, or a type called, beside methods over `Type{T}` and `Vector{T}` with a
# free `T` (#3398): a type argument's lookup type is `TypeEgal{X}`, which has a value, so dispatch refutes
# those methods by the call's other elements and runs the right one (R1580 before).
f(::Type{T}, x) where {T} = 1
v(::Vector{T}) where {T} = 2
h(::Type{T}) where {T<:Integer} = 3
h(x) = 4
struct P end
struct Q
    x::Int
end
g(x) = 5
p = P()
println(p === P())
println(Q(7).x)
println(g(Int64), " ", g(P), " ", g(1))
println(f(Int, 2), " ", f(P, p))
println(h(Int8), " ", h(Float64), " ", h(1))
p(1)
