# A NamedTuple type whose `T` isn't a tuple type (#2044): `T<:Tuple` fails before the names are read.
println(NamedTuple{(:a,), Tuple{Int64}})
NamedTuple{(:a, :a), Int64}
