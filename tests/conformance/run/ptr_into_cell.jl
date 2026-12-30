# A `Ptr` into a heap cell (#3380, layer 3): `jl_value_ptr`, which `pointer_from_objref` calls and eval
# answers itself, gives a pointer to a mutable instance whose fields are primitive bits; `unsafe_load` and
# `pointerset` read and write its fields at the element's own width, by index from 1 (`unsafe_store!`
# waits on #3539). A `Float64`'s bits read through a `Ptr{Int64}` are its word. No address is printed:
# that is the far side's.
mutable struct Cells
    a::Int64
    b::Float64
    c::Int32
    d::UInt32
end
m = Cells(1, 2.5, 3, 4)
p = ccall(:jl_value_ptr, Ptr{Int64}, (Any,), m)
println(typeof(p), " ", unsafe_load(p), " ", unsafe_load(p, 1), " ", unsafe_load(p, 2))
Core.Intrinsics.pointerset(p, 7, 1, 1)
println(m.a)
q = ccall(:jl_value_ptr, Ptr{Float64}, (Any,), m)
println(unsafe_load(q, 2))
Core.Intrinsics.pointerset(q, 1.5, 2, 1)
println(m.b, " ", unsafe_load(q, 2))
r = ccall(:jl_value_ptr, Ptr{Int32}, (Any,), m)
println(unsafe_load(r, 5), " ", unsafe_load(r, 6))
Core.Intrinsics.pointerset(r, Int32(9), 6, 1)
println(m.d, " ", typeof(m.d))
println(p === ccall(:jl_value_ptr, Ptr{Int64}, (Any,), m), " ", p === q)
