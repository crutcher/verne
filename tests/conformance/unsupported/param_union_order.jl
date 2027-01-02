# Julia sorts a union's members by their type names: `Union{A, P{T}} where T` here. The order an open
# union is made with has no name for a program's type with parameters, so this one is refused (R3055).
# Lifted by: #1236
abstract type A end
struct P{T}
    x::T
end
println(Union{P{T},A} where T)
