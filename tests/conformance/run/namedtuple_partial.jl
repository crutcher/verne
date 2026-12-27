# `NamedTuple{names}`, the partial type (#2044): rc1's `NamedTuple{names, T} where T<:Tuple`, a `UnionAll`
# printed with its names only; called on a tuple, it is `NamedTuple{names, typeof(args)}(args)`.
P = NamedTuple{(:a,)}
println(P)
println(typeof(P))
println(repr(P))
println(NamedTuple{(:a, :b)})
println(NamedTuple{()})
println(NamedTuple{(:a, :a)})
x = P((1,))
println(x)
println(typeof(x))
println(NamedTuple{(:a, :b)}((1, 2.0)))
println(NamedTuple{(:a, :b)}((1, "x")).b)
println(NamedTuple{()}(()))
println(P{Tuple{Float64}})
println(P{Tuple{Int64}}((2,)))
println(NamedTuple{(:a,)} === NamedTuple{(:a,)})
