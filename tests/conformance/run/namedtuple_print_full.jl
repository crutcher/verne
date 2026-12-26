# NamedTuple printing (#2044) when a field's type isn't concrete: rc1's `show` writes the type, then the
# values as a tuple, `@NamedTuple{a::Int64, b::Real}((1, 2))`; a field of type `Any` shows by its name
# alone. A name that isn't valid is written in `var"…"`.
println(NamedTuple{(:a, :b), Tuple{Int64, Real}}((1, 2)))
println(NamedTuple{(:a, :b), Tuple{Any, Real}}((1, 2)))
println(repr(NamedTuple{(:a,), Tuple{Any}}((1,))))
println(NamedTuple{(:a, :b), Tuple{Any, Real}})
v = NamedTuple{(Symbol("x y"), :if, Symbol("1a"), Symbol("true"), Symbol(""), :ok!), Tuple{Int64, Int64, Int64, Int64, Int64, Int64}}((1, 2, 3, 4, 5, 6))
println(v)
println(NamedTuple{(:a,), Tuple{Any}}((NamedTuple{(:b,), Tuple{Int64}}((2,)),)))
