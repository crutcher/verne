# `<:` and `isa` with an open type (#2044): NamedTuple's wrapper and the partial `NamedTuple{names}`,
# decided over the open store as dispatch decides a `where` signature. Those its decisions don't tell yet
# (a type name's value parameter, NamedTuple's names) are #2792's.
P = NamedTuple{(:a,)}
x = P((1,))
println(typeof(x) <: P)
println(x isa P)
println(P <: Any)
println(NamedTuple <: Any)
println(NamedTuple <: NamedTuple)
println(Int64 <: NamedTuple)
println(Any <: NamedTuple)
println(1 isa NamedTuple)
println((1, 2) isa NamedTuple)
println(1 isa P)
