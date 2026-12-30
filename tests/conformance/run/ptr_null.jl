# The null pointer (#3380 K2; ADR 0010 case 0007): `bitcast(Ptr{T}, 0)`, rc2's `C_NULL`, is a value of its
# own, a pointer into no cell that asks the binding nothing; its integer is 0.
z = Core.Intrinsics.bitcast(Ptr{Int64}, 0)
println(z === Core.Intrinsics.bitcast(Ptr{Int64}, UInt(0)), " ", Core.Intrinsics.bitcast(UInt, z) == 0, " ", Core.Intrinsics.bitcast(Int, z) == 0)
println(typeof(z), " ", z === Core.Intrinsics.bitcast(Ptr{Int64}, 0))
# Base's `C_NULL` (pointer.jl:18, the prelude's since #3380 K3) is that value for `Ptr{Cvoid}`.
println(typeof(C_NULL), " ", C_NULL === Core.Intrinsics.bitcast(Ptr{Cvoid}, 0), " ", Core.Intrinsics.bitcast(UInt, C_NULL) == 0)
