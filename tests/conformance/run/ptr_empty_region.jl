# One integer made a pointer twice gives equal pointers, whatever is allocated in between (#4000): an integer that points
# into no cell when it is first made a pointer points into none for the rest of the run, since a later cell gets another
# address. In Julia the integer is just some address, so the two pointers hold the same word.
mutable struct Cell
    x::Int
end
p = Core.Intrinsics.bitcast(Ptr{Int64}, 4294967296)
a = Cell(7)
q = Core.Intrinsics.bitcast(Ptr{Int64}, 4294967296)
println(a.x, " ", p === q)
# The cell's own address is asked only now, and is another.
u = Core.Intrinsics.bitcast(UInt, ccall(:jl_value_ptr, Ptr{Int64}, (Any,), a))
println(u == 0x0000000100000000, " ", Core.Intrinsics.bitcast(UInt, p) == 0x0000000100000000)
r = Core.Intrinsics.bitcast(Ptr{Int64}, u)
println(unsafe_load(r), " ", r === p)
