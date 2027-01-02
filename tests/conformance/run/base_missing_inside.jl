# `==` of tuples that hold `missing` (#3194, #4638): Base's tuple `==` (`base/tuple.jl:558-603`) compares the
# elements by `==` and is `missing` where one is and no other differs. The method that the prelude lacks there
# (`_eq` of two `Any32`) takes tuples of 32 elements and more only.
println((1, missing) === (1, missing))
println((1, missing) == (1, 2))
println((1, missing) == (2, missing))
println((missing,) != (1,))
