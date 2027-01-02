==(x::BitSigned, y::BitUnsigned) = y == x
<(x::BitSigned, y::BitUnsigned) = !(y <= x)
<=(x::BitSigned, y::BitUnsigned) = !(y < x)
