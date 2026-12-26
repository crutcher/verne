# A NamedTuple type whose names repeat one (#2044): rc1's error names the first that repeats.
println(NamedTuple{(:a, :b), Tuple{Int64, Int64}})
NamedTuple{(:a, :b, :b, :a), Tuple{Int64, Int64, Int64, Int64}}
