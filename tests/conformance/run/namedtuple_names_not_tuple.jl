# A NamedTuple type whose names aren't a tuple (#2044).
println(NamedTuple{(:a,), Tuple{Int64}})
NamedTuple{:a, Tuple{Int64}}
