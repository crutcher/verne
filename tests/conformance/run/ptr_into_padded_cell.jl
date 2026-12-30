# A `Ptr` into a heap cell whose layout has padding (#3517): `unsafe_load` and `pointerset` reach each
# field at its offset in Julia's layout, the ones after padding too, and a store changes its field alone.
# The padding itself isn't read: it has no value Julia promises (and Verne refuses to load it).
mutable struct Padded
    a::Int8
    b::Int64
    c::Bool
    d::Int32
    e::UInt16
end
m = Padded(1, 2, true, 3, 4)
p = ccall(:jl_value_ptr, Ptr{Int64}, (Any,), m)
println(unsafe_load(p, 2))
Core.Intrinsics.pointerset(p, 77, 2, 1)
println(m.a, " ", m.b, " ", m.c, " ", m.d, " ", m.e)
q = ccall(:jl_value_ptr, Ptr{Int32}, (Any,), m)
println(unsafe_load(q, 6))
Core.Intrinsics.pointerset(q, Int32(-9), 6, 1)
r = ccall(:jl_value_ptr, Ptr{UInt16}, (Any,), m)
println(unsafe_load(r, 13))
Core.Intrinsics.pointerset(r, 0x0506, 13, 1)
s = ccall(:jl_value_ptr, Ptr{Int8}, (Any,), m)
println(unsafe_load(s), " ", unsafe_load(s, 17))
Core.Intrinsics.pointerset(s, Int8(-1), 1, 1)
println(m.a, " ", m.b, " ", m.c, " ", m.d, " ", m.e)
# A struct that ends in padding, of 16 bytes, and one with a 16-byte field.
mutable struct Tail
    a::Int64
    b::Int8
end
t = Tail(5, 6)
u = ccall(:jl_value_ptr, Ptr{Int8}, (Any,), t)
println(unsafe_load(u, 9))
Core.Intrinsics.pointerset(u, Int8(7), 9, 1)
println(t.a, " ", t.b)
mutable struct Wide
    a::Int8
    b::Int128
end
w = Wide(1, 2)
v = ccall(:jl_value_ptr, Ptr{Int128}, (Any,), w)
println(unsafe_load(v, 2))
Core.Intrinsics.pointerset(v, Int128(3), 2, 1)
println(w.a, " ", w.b)
