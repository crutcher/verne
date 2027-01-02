# `Type` and `Type{T} where T` are one type (#1006), whatever order a program makes them in.
println(Type === (Type{T} where T), " ", (Type{T} where T) === Type, " ", Type === (Type{T} where {Union{}<:T<:Any}))
println((Type{T} where T), " ", typeof(Type{T} where T), " ", typeof(Type))
# A variable of another name or with a bound of its own makes another type.
println(Type === (Type{S} where S), " ", Type === (Type{T} where T<:Integer), " ", Type === (Type{T} where T>:Int))
struct P{T} end
struct Q{A, B} end
println(P{Type} === P{Type{T} where T}, " ", P{Type{T} where T} === P{Type})
println(P{Type{T} where T}, " ", P{Type{T} where T}())
println(Q{Type, Type{T} where T} === Q{Type{T} where T, Type}, " ", Q{Type{T} where T, Int} <: (Q{Type, B} where B))
println(Tuple{Type} === Tuple{Type{T} where T}, " ", Tuple{Int, Type{T} where T})
println(Union{Function, Type}, " ", Union{Function, Type} === Union{Type{T} where T, Function}, " ", Union{Type, Type{T} where T} === Type)
println(Union{Type{T} where T, Int, Symbol}, " ", Union{DataType, Type{T} where T})
println(Vector{Type} === Vector{Type{T} where T}, " ", Vector{Type{T} where T})
println(Type{Type} === Type{Type{T} where T})
f(x) = x === Type
println(f(Type{T} where T), " ", f(Type), " ", f(Type{S} where S), " ", f(DataType))
