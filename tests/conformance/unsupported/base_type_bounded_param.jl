# Unicode.jl:188's signature (#2355): `AbstractUnitRange{<:Integer}`, a `UnionAll` parameter of the
# method's `Tuple`, which `gsettle`'s wrapper rule declines (bare `Unsupported`).
# Lifted by: #2981
graphemes(s::AbstractString, r::AbstractUnitRange{<:Integer}) = last(r) - first(r) + 1
println(graphemes("abc", 1:2))
