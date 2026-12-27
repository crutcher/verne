# `Char(x)` of a UInt32 from 0x200000 (#2720): `Char(u::UInt32)`'s CodePointError.
println(repr(Char(0x001fffff)))
println(Char(0x00200000))
