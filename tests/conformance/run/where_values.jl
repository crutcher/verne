# `where` as a value outside a signature, and a curly's bound `<:X` (#3012, #2450): Julia lowers both to
# `Core.TypeVar` and `Core.UnionAll` calls, which run as the same calls written out do.
println(Tuple{T} where T)
println(Tuple{T} where T<:Integer)
println(Int where T)
println(Union{T, Int} where T)
println(Tuple{T, T} where T)
println(Tuple{T, S} where {T, S<:T})
println(Ref{<:Integer})
println(Tuple{<:Integer, >:Int})
x = Tuple{T} where T<:Number
println(Tuple{Int} <: x, " ", Tuple{String} <: x)
println(Tuple{Int, Int} <: (Tuple{T, T} where T))
println(typeof(Tuple{T} where T))
f() = Tuple{T, Int} where T
println(f())
