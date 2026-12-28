# `==` of tuples that hold `missing` (#3194): rc1's tuple `==` (`base/tuple.jl:558-603`) compares the
# elements by `==` and is `missing` where one is; the builtin compares them by its own, so it is refused
# (R1517).
# Lifted by: #2992
println((1, missing) === (1, missing))
println((1, missing) == (1, 2))
