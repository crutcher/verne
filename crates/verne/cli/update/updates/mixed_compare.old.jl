==(x::BitSigned,   y::BitUnsigned) = (x >= 0) & (unsigned(x) == y)
<( x::BitSigned,   y::BitUnsigned) = (x <  0) | (unsigned(x) <  y)
<=(x::BitSigned,   y::BitUnsigned) = (x <  0) | (unsigned(x) <= y)
