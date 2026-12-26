# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0521 is one program asking for copysign.
# which on the original calls selected int.jl:196.

# base/int.jl:10
const BitSigned32_types      = (Int8, Int16, Int32)

# base/int.jl:14
const BitSigned64_types      = (BitSigned32_types..., Int64)

# base/int.jl:18
const BitSigned_types        = (BitSigned64_types..., Int128)

# base/int.jl:34
const BitSigned        = Union{BitSigned_types...}

# base/int.jl:188
# In Main, flipsign_int → Core.Intrinsics.flipsign_int.
flipsign(x::T, y::T) where {T<:BitSigned} = Core.Intrinsics.flipsign_int(x, y)

# base/int.jl:196
copysign(x::Signed, y::Signed)  = flipsign(x, x ⊻ y)

# Calls
println(copysign(-2, 5))
println(copysign(0, 1))
println(copysign(1, 1))
println(copysign(6, -4))
println(copysign(7, 3))
println(copysign(36, 24))
println(copysign(-8, -3))
