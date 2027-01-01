# As ptr_empty_region.jl, for an integer computed from a cell's address (#4000): 2^32 bytes past one cell is no other cell,
# also not the one that is allocated next.
mutable struct BoxedWord
    x::Int64
end
a = BoxedWord(3)
base = ccall(:jl_value_ptr, Ptr{Int64}, (Any,), a)
word = Core.Intrinsics.bitcast(UInt, base) + UInt(4294967296)
p = Core.Intrinsics.bitcast(Ptr{Int64}, word)
b = BoxedWord(7)
q = Core.Intrinsics.bitcast(Ptr{Int64}, word)
println(a.x, " ", b.x, " ", p === q)
# Cells keep their addresses, in whatever order they are asked.
c = BoxedWord(8)
d = BoxedWord(9)
u = Core.Intrinsics.bitcast(UInt, ccall(:jl_value_ptr, Ptr{Int64}, (Any,), d))
v = Core.Intrinsics.bitcast(UInt, ccall(:jl_value_ptr, Ptr{Int64}, (Any,), c))
println(u == v, " ", u == word, " ", v == word)
println(u == Core.Intrinsics.bitcast(UInt, ccall(:jl_value_ptr, Ptr{Int64}, (Any,), d)))
println(unsafe_load(Core.Intrinsics.bitcast(Ptr{Int64}, u)), " ", unsafe_load(Core.Intrinsics.bitcast(Ptr{Int64}, v)))
