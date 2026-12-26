# `first` of the empty NamedTuple (#2044): Base's error for an empty collection.
E = NamedTuple{(), Tuple{}}(())
println(length(E))
first(E)
