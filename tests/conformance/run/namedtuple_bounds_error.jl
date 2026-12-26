# An index out of a NamedTuple's range (#2044): a BoundsError on its type.
x = NamedTuple{(:a, :b), Tuple{Int64, Float64}}((1, 2.0))
println(x.a)
x[3]
