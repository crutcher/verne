# A NamedTuple's values converted to its types (#2044): a Float64 that isn't whole is no Int64.
println(NamedTuple{(:a,), Tuple{Float64}}((1,)).a)
NamedTuple{(:a, :b), Tuple{Int64, Int64}}((1.5, 2))
