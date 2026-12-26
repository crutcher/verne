# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0330 is one program asking for abs.
# which on the original calls selected int.jl:234.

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

# base/int.jl:234
abs(x::Signed) = flipsign(x,x)

# Calls
println(abs(0))
println(abs(1))
println(abs(-1))
println(abs(2))
println(abs(-7))
println(abs(42))
println(abs(typemin(Int)))
println(abs(typemax(Int)))
