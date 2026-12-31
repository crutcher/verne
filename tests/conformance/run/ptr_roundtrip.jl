# A pointer's integer and back (#3380 K2; ADR 0010 case 0007 as amended by Q2): `bitcast(UInt, p)` of a
# pointer into a cell asks the binding for the cell's digits, and `bitcast(Ptr{T}, k)` of that integer asks
# it which cell the integer names, so the round trip gives the pointer back and loads through it. Only
# comparisons are printed: an address is the far side's (class Any, ADR 0008).
mutable struct Held
    a::Int64
    b::Int64
end
h = Held(5, 9)
p = ccall(:jl_value_ptr, Ptr{Int64}, (Any,), h)
u = Core.Intrinsics.bitcast(UInt, p)
i = Core.Intrinsics.bitcast(Int, p)
q = Core.Intrinsics.bitcast(Ptr{Int64}, u)
println(unsafe_load(q) == h.a, " ", unsafe_load(q, 2) == h.b, " ", q === p, " ", u % 16 == 0, " ", u != 0)
r = Core.Intrinsics.bitcast(Ptr{Int64}, i)
println(r === p, " ", Core.Intrinsics.bitcast(UInt, r) == u, " ", typeof(q))
s = Core.Intrinsics.bitcast(Ptr{Int64}, u + 0x8)
println(unsafe_load(s) == h.b, " ", Core.Intrinsics.bitcast(UInt, s) - u == 8)
# Retyped and moved (#3380 K3): `bitcast(Ptr{U}, p)` keeps the cell and offset; `add_ptr` and `sub_ptr` move
# it by bytes, asking nothing.
b = Core.Intrinsics.bitcast(Ptr{UInt8}, p)
println(typeof(b), " ", Core.Intrinsics.bitcast(Ptr{Int64}, b) === p, " ", Core.Intrinsics.bitcast(UInt, b) == u)
t = Core.Intrinsics.add_ptr(p, UInt(8))
println(unsafe_load(t) == h.b, " ", t === s, " ", Core.Intrinsics.sub_ptr(t, UInt(8)) === p)
