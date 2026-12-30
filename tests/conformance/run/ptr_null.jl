# The null pointer (#3380 K2; ADR 0010 case 0007): `bitcast(Ptr{T}, 0)`, rc2's `C_NULL`, is a value of its
# own, a pointer into no cell that asks the binding nothing; its integer is 0.
z = Core.Intrinsics.bitcast(Ptr{Int64}, 0)
println(z === Core.Intrinsics.bitcast(Ptr{Int64}, UInt(0)), " ", Core.Intrinsics.bitcast(UInt, z) == 0, " ", Core.Intrinsics.bitcast(Int, z) == 0)
println(typeof(z), " ", z === Core.Intrinsics.bitcast(Ptr{Int64}, 0))
