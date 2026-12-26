# `iterate` of a NamedTuple from 0 (#2044): a BoundsError, as Base's indexing gives.
x = NamedTuple{(:a, :b), Tuple{Int64, Float64}}((1, 2.0))
println(x.a)
iterate(x, 0)
