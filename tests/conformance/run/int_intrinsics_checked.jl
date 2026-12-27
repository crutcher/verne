# Core.Intrinsics' shifts and `checked_*` functions by their paths (#2733, layer 2), on every integer type.
# A shift's count may be of any integer type or `Bool`, read unsigned, so a negative count is past the
# width; a checked sum, difference or product is the wrapped word and whether the exact result overflowed;
# `checked_srem_int` of `typemin` by -1 is 0. Called inside functions and at top level.
shifts(a, c) = (Core.Intrinsics.shl_int(a, c), Core.Intrinsics.lshr_int(a, c), Core.Intrinsics.ashr_int(a, c))
checked(a, b) = (Core.Intrinsics.checked_sadd_int(a, b), Core.Intrinsics.checked_uadd_int(a, b),
    Core.Intrinsics.checked_ssub_int(a, b), Core.Intrinsics.checked_usub_int(a, b),
    Core.Intrinsics.checked_smul_int(a, b), Core.Intrinsics.checked_umul_int(a, b))
cdivs(a, b) = (Core.Intrinsics.checked_udiv_int(a, b), Core.Intrinsics.checked_srem_int(a, b), Core.Intrinsics.checked_urem_int(a, b))
csdiv(a, b) = Core.Intrinsics.checked_sdiv_int(a, b)

println(shifts(-8, 1))
println(shifts(-8, Int8(-1)))
println(shifts(Int8(-8), UInt128(2)))
println(shifts(UInt16(40000), true))
println(shifts(Int32(-1), UInt8(31)))
println(shifts(typemin(Int128), Int16(127)))
println(shifts(UInt64(12345), 64))
println(checked(typemax(Int64), 1))
println(checked(typemin(Int64), -1))
println(checked(Int8(-127), Int8(-1)))
println(checked(Int8(-128), Int8(-1)))
println(checked(UInt8(200), UInt8(100)))
println(checked(Int16(-16), Int16(2048)))
println(checked(UInt32(65536), UInt32(65536)))
println(checked(Int128(1267650600228229401496703205376), Int128(67108864)))
println(checked(typemax(UInt128), UInt128(1)))
println(checked(UInt64(0), UInt64(5)))
println(cdivs(Int8(-128), Int8(-1)))
println(cdivs(UInt16(7), UInt16(3)))
println(cdivs(-7, 2))
println(csdiv(-7, 2))
println(csdiv(Int32(100), Int32(-7)))
println(Core.Intrinsics.checked_sadd_int(Int8(100), Int8(100)))
println(Core.Intrinsics.shl_int(UInt8(1), 7))
println(Core.Intrinsics.checked_srem_int(typemin(Int16), Int16(-1)))
println(typeof(Core.Intrinsics.checked_umul_int(UInt8(16), UInt8(16))))
