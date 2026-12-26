# NamedTuple's wrapper is an open type (#2044): its node is in the open store a process starts with,
# so it bounds a TypeVar, and `T where T<:NamedTuple` is NamedTuple itself.
T = TypeVar(:T, NamedTuple)
println(T)
println(typeof(T))
println(UnionAll(T, T))
println(UnionAll(T, Tuple{T}))
S = TypeVar(:S, Union{}, NamedTuple)
println(S)
println(TypeVar(:U, Union{}))
println(Union{})
