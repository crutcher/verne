# Typed vector literals (#2061, layer 1): `T[a, b, …]` and `T[]`, rc2's `getindex(::Type{T}, vals...)`,
# and the reads a vector has so far: `length`, `a[i]`, `a[end]`, `firstindex`, `isempty`, `for`.
k = UInt32[0x5a827999, 0x6ed9eba1, 0x8f1bbcdc, 0xca62c1d6]
println(length(k))
println(k[1])
println(k[end] === 0xca62c1d6)
println(typeof(k))
println(k isa Vector{UInt32}, " ", k isa AbstractVector{UInt32}, " ", k isa DenseVector{UInt32})
println(k isa AbstractVector{Int})
# Each element as `setindex!` stores it: a number converted to `T`.
f = Float64[1, 2, 3]
println(typeof(f[2]), " ", f[2])
w = UInt64[1, 0xff]
println(typeof(w[1]), " ", w[2])
b = Int[true, 0x02]
println(typeof(b[1]), " ", b[1] + b[2])
# Empty ones.
e = Int[]
println(length(e), " ", isempty(e), " ", isempty(k), " ", typeof(e))
# Iteration.
s = 0
for x in Int[10, 20, 30]
    global s += x
end
println(s)
println(iterate(Int[5]), " ", iterate(Int[5], 2))
println(firstindex(k), " ", lastindex(k))
# A vector is itself by its cell: `===` tells two equal ones apart.
k2 = k
println(k2 === k, " ", UInt32[1] === UInt32[1])
# Inside a tuple, and in a struct's field.
t = (k, 1)
println(t[1] === k, " ", length(t))
struct Holder
    v::Vector{Int}
end
h = Holder(Int[7, 8])
println(h.v[2])
# Dispatch by the element type (an open `AbstractVector` beside them gives up, R1580: #3021).
g(v::Vector{UInt32}) = "u32 vector"
g(v::Vector{Int}) = "vector"
g(x) = "other"
println(g(k), " ", g(Int[1]), " ", g(1))
const K = UInt64[0x0000000000000001, 0x0000000000008082]
println(K[2])
