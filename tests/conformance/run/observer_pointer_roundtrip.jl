# The binding's digits can go back into a pointer to the same live cell (#4037).
mutable struct C
    x::Int
end
r = C(2)
p = ccall(:jl_value_ptr, Ptr{Int}, (Any,), r)
k = Core.Intrinsics.bitcast(UInt, p)
q = Core.Intrinsics.bitcast(Ptr{Int}, k)
println(p === q, " ", unsafe_load(q))
