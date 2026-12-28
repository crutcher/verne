# `Char(x)` of an integer type other than Int64 (`char.jl:54`, `Char(UInt32(x))`; `:229` for Int8 and
# UInt8): what the Unicode stdlib's `graphemes(s, m:n)` makes with `eltype(s)(0x00000000)` (#2720).
println(repr(Char(0x00000000)), " ", repr(Char(0x00000041)), " ", Char(0xe9), " ", Char(Int8(65)), " ", Char(Int16(233)))
println(repr(Char(0x0010ffff)), " ", repr(Char(0x00110000)), " ", Char(UInt16(0x20ac)), " ", Char(Int128(66)), " ", Char(UInt128(67)))
println(Char(UInt64(68)), Char(Int32(69)), " ", typeof(Char(0x41)), " ", Char(0x80) == Char(128), " ", repr(Char(0x80)))
