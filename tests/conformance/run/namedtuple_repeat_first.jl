# A NamedTuple type's names are checked in turn (#2044): a repeat before a name that isn't a symbol is
# the error rc1 gives.
println(NamedTuple{(:a,), Tuple{Int64}})
NamedTuple{(:a, :a, 1), Tuple{Int64, Int64, Int64}}
