# A value holding an open type (#2585): `typeof` of a tuple of one is the tuple of its kinds, `isa` asks its
# kind, and dispatch looks it up by its kind where no method of the table is over open types, as rc1
# answers: a closed signature tells `Tuple{T}` from another `DataType` no more than Julia's does.
T = TypeVar(:T)
println(typeof((Tuple{T},)))
println(typeof((T,)))
println(typeof((Union{T, Int},)))
println(typeof((Type{T},)))
println(typeof((UnionAll(T, Tuple{T}), 1)))
println(isa(Tuple{T}, DataType))
println(isa(T, TypeVar))
println(isa(T, Type))
println(isa(Tuple{T}, Type))
println(isa(Union{T, Int}, Union))
println(isa(Type{T}, Core.TypeEq))
println(isa(UnionAll(T, Tuple{T}), UnionAll))
println(isa(Tuple{T}, Type{Int}))
println(isa((Tuple{T},), Tuple{DataType}))
println(T isa Any)
k(x::DataType) = 1
k(x::TypeVar) = 2
k(x) = 3
println(k(Tuple{T}), k(T), k(Union{T, Int}))
