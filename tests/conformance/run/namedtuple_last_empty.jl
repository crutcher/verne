# `last` of the empty NamedTuple (#2044): its index 0, out of range.
E = NamedTuple{(), Tuple{}}(())
println(length(E))
last(E)
