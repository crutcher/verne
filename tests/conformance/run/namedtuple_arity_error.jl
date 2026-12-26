# A NamedTuple from a tuple of another length (#2044): Base's constructor refuses it.
println(NamedTuple{(:a,), Tuple{Int64}}((1,)).a)
NamedTuple{(:a, :b), Tuple{Int64, Float64}}((1, 2, 3))
