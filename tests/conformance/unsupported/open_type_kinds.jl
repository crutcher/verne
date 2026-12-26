# `typeof` of an open type is its kind, as Julia 1.14 answers (#2518): `TypeVar` for a variable,
# `DataType` for a tuple of a free variable, `Union` for a union, `TypeEq` for `Type{T}`, `UnionAll` for a
# binder. Each open value carries its kind (`types::gnodes::open_ref`), but `TypeVar` isn't a value yet,
# so the first line is refused.
# Lifted by: #2585
T = TypeVar(:T)
println(typeof(T))
println(typeof(Tuple{T}))
println(typeof(Tuple{Int, Vararg{T}}))
println(typeof(Union{T, Int}))
println(typeof(Type{T}))
println(typeof(UnionAll(T, Tuple{T})))
