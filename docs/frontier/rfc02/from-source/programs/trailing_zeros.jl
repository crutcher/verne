# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0339 is one program asking for trailing_zeros.
# which on the original calls selected int.jl:505.

# base/int.jl:10-11
const BitSigned32_types      = (Int8, Int16, Int32)
const BitUnsigned32_types    = (UInt8, UInt16, UInt32)

# base/int.jl:14-15
const BitSigned64_types      = (BitSigned32_types..., Int64)
const BitUnsigned64_types    = (BitUnsigned32_types..., UInt64)

# base/int.jl:18-20
const BitSigned_types        = (BitSigned64_types..., Int128)
const BitUnsigned_types      = (BitUnsigned64_types..., UInt128)
const BitInteger_types       = (BitSigned_types..., BitUnsigned_types...)

# base/int.jl:36
const BitInteger       = Union{BitInteger_types...}

# base/int.jl:505
# In Main, cttz_int → Core.Intrinsics.cttz_int.
trailing_zeros(x::BitInteger) = (Core.Intrinsics.cttz_int(x) % Int)::Int

# Calls
println(trailing_zeros(0))
println(trailing_zeros(1))
println(trailing_zeros(-1))
println(trailing_zeros(2))
println(trailing_zeros(-7))
println(trailing_zeros(42))
println(trailing_zeros(typemin(Int)))
println(trailing_zeros(typemax(Int)))
