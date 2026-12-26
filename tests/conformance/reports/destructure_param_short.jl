# A destructured parameter (#2079) given a tuple too short: `indexed_iterate` throws a BoundsError.
f((a, b)) = a
println(f((1, 2)))
f((1,))
