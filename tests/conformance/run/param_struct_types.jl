# Struct declarations with parameters (#1702): a parameter plain or bounded, under `Any` or an abstract
# type, mutable or not. The name is a `UnionAll`; applying it
# gives an instance, the same one each time. Default constructors come next (#1703).
abstract type Shape end
struct P{T}
    x::T
end
mutable struct Q{T<:Real, U} <: Shape
    a::T
    b::U
    c::Int
end
println(P{Int})
println(typeof(P))
println(Q{Int, String})
println(Q{Float64, P{Int}})
println(P{Int} === P{Int})
println(P{Int} === P{Bool})
