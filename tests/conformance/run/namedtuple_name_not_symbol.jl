# A NamedTuple type with a name that isn't a symbol (#2044).
println(NamedTuple{(:a,), Tuple{Int64}})
NamedTuple{(:a, 1), Tuple{Int64, Int64}}
