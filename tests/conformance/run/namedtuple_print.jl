# NamedTuple printing (#2044): `print`, `println`, `string` and `repr` write one as rc1's `show` does,
# `(a = 1, b = 2.0)`, with one field `(a = 1,)`, with none `NamedTuple()`, its values as `show` writes
# them, inside a tuple, a struct or another NamedTuple too.
x = NamedTuple{(:a, :b), Tuple{Int64, Float64}}((1, 2.0))
println(x)
print(x)
println()
println(string(x))
println(repr(x))
println(string("x = ", x, "!"))
y = NamedTuple{(:a,), Tuple{Int64}}((1,))
println(y)
z = NamedTuple{(), Tuple{}}(())
println(z)
println(repr(z))
s = NamedTuple{(:s, :c, :y, :n), Tuple{String, Char, Symbol, Nothing}}(("hi", 'c', :q, nothing))
println(s)
print(s, 1, (1, s))
println()
println((y, z))
n = NamedTuple{(:p, :q), Tuple{typeof(y), Tuple{Int64, typeof(z)}}}((y, (3, z)))
println(n)
struct S
    f
end
println(S(y))
println(NamedTuple{(:a,), Tuple{UInt8}}((0x01,)))
println(NamedTuple{(:t,), Tuple{DataType}}((Int64,)))
println(repr(NamedTuple{(:b,), Tuple{Bool}}((true,))))
