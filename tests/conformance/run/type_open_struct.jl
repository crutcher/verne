# A declared type name over open parameters (#1236): `Type{P}` of its wrapper, `P{S}` of a `TypeVar`, and
# `Type{P{S}}`, each printed as rc1 prints it, so that methods over them define, as the default
# constructors' signatures need (#1703). Calling them is #1503's.
struct P{T}
    x::T
end
println(Type{P})
println(typeof(Type{P}))
S = TypeVar(:S)
println(P{S})
println(Type{P{S}})
println(typeof(P{S}))
println(P{S} === P{S})
U = TypeVar(:U, Integer)
println(P{U})
struct Q{A<:Integer, B}
    a::A
    b::B
end
println(Q{U, S})
println(Q{Int, S})
f(::Type{P}) = 1
g(::Type{P{T}}) where T = T
h(x::P{T}) where T = 3
println("defined")
