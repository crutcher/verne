# NamedTuple's types (#2044, layer 3): `Core.apply_type(NamedTuple, names, T)` makes `@NamedTuple{…}`, a
# DataType of Core's type name, the first spelling kept.
T = NamedTuple{(:a, :b), Tuple{Int64, Float64}}
println(T)
println(typeof(T))
println(T === NamedTuple{(:a, :b), Tuple{Int64, Float64}})
println(NamedTuple{(), Tuple{}})
println(NamedTuple{(Symbol("x y"), :+), Tuple{Int64, String}})
println(NamedTuple{(:a,), Tuple{Real}})
println(NamedTuple{(:n,), Tuple{NamedTuple{(:a,), Tuple{Int64}}}})
println(NamedTuple)
println(typeof(NamedTuple))
