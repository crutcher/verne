# `NamedTuple{names}(args)` with a tuple of another length (#2044): rc1 makes `NamedTuple{names, typeof(args)}`,
# whose names and field types differ in length.
println(NamedTuple{(:a,)}((1,)))
NamedTuple{(:a,)}((1, 2))
