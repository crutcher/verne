# Base's checked arithmetic (#2065): rc1's base/checked.jl and base/gmp.jl's `BigInt` methods as Base's
# source, on the overflow-checking intrinsics `Core.Intrinsics.checked_sadd_int` and kin, which Verne runs
# as primitives. The intrinsic's name, not the type, says signed or unsigned.
println(Core.Intrinsics.checked_sadd_int(Int8(127), Int8(1)))
println(Core.Intrinsics.checked_sadd_int(UInt8(127), UInt8(1)))
println(Core.Intrinsics.checked_uadd_int(Int8(-1), Int8(1)))
println(Core.Intrinsics.checked_ssub_int(Int16(-32768), Int16(1)))
println(Core.Intrinsics.checked_usub_int(UInt32(1), UInt32(2)))
println(Core.Intrinsics.checked_smul_int(typemin(Int128), Int128(-1)))
println(Core.Intrinsics.checked_umul_int(typemax(UInt128), UInt128(2)))
println(Core.Intrinsics.checked_smul_int(Int64(3037000500), Int64(3037000500)))
println(Core.Intrinsics.checked_ssub_int(1, 2), Core.Intrinsics.checked_usub_int(1, 2))
println(Core.Intrinsics.checked_smul_int(Int8(-128), Int8(-1)))
for T in (Int8, Int16, Int32, Int64, Int128, UInt8, UInt16, UInt32, UInt64, UInt128)
    println(T, " ", Base.add_with_overflow(typemax(T), T(1)), " ", Base.sub_with_overflow(typemin(T), T(1)),
            " ", Base.add_with_overflow(T(2), T(3)), " ", Base.sub_with_overflow(T(5), T(3)))
    println(Base.checked_add(T(3)), " ", Base.checked_mul(T(3)))
end
for T in (Int8, Int16, Int32, Int64, UInt8, UInt16, UInt32, UInt64)
    println(T, " ", Base.mul_with_overflow(typemax(T), T(2)), " ", Base.mul_with_overflow(T(5), T(6)))
end
println(Base.mul_with_overflow(Int8(-128), Int8(-1)), " ", Base.sub_with_overflow(Int8(-100), Int8(29)))
println(Base.checked_abs(UInt8(5)), " ", Base.checked_abs(true), " ", Base.checked_abs(false), " ", Base.checked_length(1:4))
println(Base.checked_neg(BigInt(2)), " ", Base.mul_with_overflow(BigInt(2), BigInt(3)), " ",
        Base.add_with_overflow(typemax(Int64) + BigInt(1), BigInt(1)), " ", Base.sub_with_overflow(BigInt(0), BigInt(1)))
