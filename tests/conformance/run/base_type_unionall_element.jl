# A signature with a `UnionAll` element and no binders of its own (#3006): `Tuple{typeof(f),
# AbstractRange}` is decided element by element (`grefute::split_tuple`), the element by the search.
f(x::AbstractRange) = "range"
g(r::AbstractUnitRange{<:Integer}) = "unit range"
h(x::AbstractVector{<:Integer}) = "vector"
k(s::AbstractString, r::AbstractRange) = length(r)
println(f(1:3))
println(g(2:5))
println(h(1:0))
println(k("abc", 1:4))
