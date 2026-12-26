# A NamedTuple type's `T` outside `T<:Tuple` is the error rc1 gives before the names are read (#2044).
println(NamedTuple{(:a,), Tuple{Int64}})
NamedTuple{(:a, 1), Int64}
