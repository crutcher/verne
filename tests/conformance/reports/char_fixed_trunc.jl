# `Char(x)` of a UInt64 past UInt32 (#2720): `UInt32(x)`'s InexactError, `trunc`, the value as a UInt64 shows.
println(Char(UInt64(66)))
println(Char(0x0000010000000000))
