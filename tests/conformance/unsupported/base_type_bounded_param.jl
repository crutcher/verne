# Unicode.jl:188's signature (#2355): `AbstractUnitRange{<:Integer}`, a `UnionAll` parameter of the
# method's `Tuple`, defines (#2981), but dispatch's verdict on a signature with a `UnionAll` element gives
# up (`grefute::sub_closed`).
# Lifted by: #3006
graphemes(s::AbstractString, r::AbstractUnitRange{<:Integer}) = last(r) - first(r) + 1
println(graphemes("abc", 1:2))
