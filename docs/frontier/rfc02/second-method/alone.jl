# The compiled whole call against Julia's answer, on edge values and 190 random ones.
using Random
VERSION == v"1.14.0-rc1" || error("expected Julia 1.14.0-rc1")
binary, file, name, types = ARGS
include(file)
op = getfield(@__MODULE__, Symbol(name))
edges = UInt64[0, 1, 2, 3, 63, 64, typemax(Int64), UInt64(1) << 63, typemax(UInt64) - 1, typemax(UInt64)]
rng = Xoshiro(1)
draw(t, i) = t == "Bool" ? UInt64(rand(rng, Bool)) : i <= 10 ? edges[i] : i <= 40 ? rand(rng, edges) : rand(rng, UInt64)
value(t, b) = t == "Bool" ? b == 1 : t == "Int" ? reinterpret(Int64, b) : error("only Int and Bool")
bits(v::Bool) = UInt64(v)
bits(v::Int64) = reinterpret(UInt64, v)
kinds = split(types, ',')
for i in 1:200
    args = [draw(t, i) for t in kinds]
    want = bits(op(map(value, kinds, args)...))
    got = split(readchomp(`$binary $args`))
    got[1] == string(want) || error("differs at $args: $got, not $want")
end
println("200 inputs as in Julia")
