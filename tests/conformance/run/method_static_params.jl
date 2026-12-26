# Static parameters read in a method's body (#1236, layer 4b): each is the type dispatch bound, in
# `where` order, the first outermost, and a bound narrows what applies.
f(x::T) where T = T
println(f(3))
g(x::T, y::S) where {T, S} = (T, S)
println(g(1, 2.0))
h(x::Tuple{T}) where T<:Integer = T
println(h((Int8(1),)))
k(x::T, y::T) where T = x
println(k(1, 2))
