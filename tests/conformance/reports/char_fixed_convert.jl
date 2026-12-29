# `Char(x)` of a negative Int32 (#2720): `UInt32(x)`'s InexactError, `convert`, since the widths are the same.
println(Char(Int32(66)))
println(Char(Int32(-2)))
