# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0520 is one program asking for flipsign.
# which on the original calls selected int.jl:188.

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

# Calls
println(flipsign(-2, 5))
println(flipsign(0, 1))
println(flipsign(1, 1))
println(flipsign(6, -4))
println(flipsign(7, 3))
println(flipsign(36, 24))
println(flipsign(-8, -3))
