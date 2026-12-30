# Base's two-argument checked arithmetic (#2065): rc1's `checked_add(x::Integer, y::Integer)` promotes and
# `checked_add(x::T, y::T) where T<:SignedInt` computes, and dispatch between the two is refused.
# Lifted by: #2941
println(Base.checked_mul(Int8(3)))
println(Base.checked_add(Int8(1), Int8(2)))
