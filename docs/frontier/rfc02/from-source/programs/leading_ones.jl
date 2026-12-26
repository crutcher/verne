# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0341 is one program asking for leading_ones.
# which on the original calls selected int.jl:534.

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

# base/int.jl:492
# In Main, ctlz_int → Core.Intrinsics.ctlz_int.
leading_zeros(x::BitInteger) = (Core.Intrinsics.ctlz_int(x) % Int)::Int

# base/int.jl:534
leading_ones(x::Integer) = leading_zeros(~x)

# Calls
println(leading_ones(UInt32(0)))
println(leading_ones(UInt32(1)))
println(leading_ones(UInt32(2)))
println(leading_ones(UInt32(2147483648)))
println(leading_ones(UInt32(4294967295)))
