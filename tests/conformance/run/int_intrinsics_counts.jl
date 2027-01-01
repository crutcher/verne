# The intrinsics that count an integer's bits, turn its bytes around, and take a float to an integer type (#4424).
ctlz = Core.Intrinsics.ctlz_int
println(Core.Intrinsics.ctlz_int(1), " ", Core.Intrinsics.ctlz_int(0x00), " ", Core.Intrinsics.ctlz_int(Int32(-1)))
println(Core.Intrinsics.cttz_int(8), " ", Core.Intrinsics.cttz_int(0x00), " ", Core.Intrinsics.cttz_int(Int16(0)))
println(Core.Intrinsics.ctpop_int(255), " ", Core.Intrinsics.ctpop_int(-1), " ", Core.Intrinsics.ctpop_int(0x0f))
println(Core.Intrinsics.bswap_int(0x0102), " ", Core.Intrinsics.bswap_int(1), " ", Core.Intrinsics.bswap_int(0x01020304))
println(ctlz(Int128(5)), " ", typeof(ctlz(Int128(5))), " ", typeof(ctlz(0x01)))
counts(x) = (Core.Intrinsics.ctlz_int(x), Core.Intrinsics.cttz_int(x), Core.Intrinsics.ctpop_int(x))
for x in (Int8(-128), 0x10, Int16(300), 0xff00, Int32(-2), 0x00010000, typemin(Int64), 0x0123456789abcdef, Int128(1), typemax(UInt128))
    println(counts(x))
end
turn(x) = Core.Intrinsics.bswap_int(x)
println(turn(Int16(-2)), " ", turn(Int32(7)), " ", turn(0x0123456789abcdef), " ", turn(Int128(1)), " ", turn(0x000102030405060708090a0b0c0d0e0f))
unsigned_of(T, x) = Core.Intrinsics.fptoui(T, x)
println(unsigned_of(UInt64, 3.9), " ", unsigned_of(UInt8, 255.5), " ", unsigned_of(UInt16, 0.99), " ", unsigned_of(UInt32, 4294967295.0))
signed_of(T, x) = Core.Intrinsics.fptosi(T, x)
println(signed_of(Int8, -128.7), " ", signed_of(Int16, 300.5), " ", signed_of(Int32, -2147483648.0), " ", signed_of(Int64, -1.5), " ", signed_of(Int128, 1.0e15))
