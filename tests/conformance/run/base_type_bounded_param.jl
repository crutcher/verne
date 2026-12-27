# Unicode.jl:188's signature (#2355): `AbstractUnitRange{<:Integer}`, a `UnionAll` element of the
# method's `Tuple` (#2981), decided element by element (`grefute::split_tuple`, #3006).
graphemes(s::AbstractString, r::AbstractUnitRange{<:Integer}) = last(r) - first(r) + 1
println(graphemes("abc", 1:2))
