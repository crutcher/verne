# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0356 is one program asking for ispow2.
# which on the original calls selected intfuncs.jl:624.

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

# base/int.jl:479
# In Main, ctpop_int → Core.Intrinsics.ctpop_int.
count_ones(x::BitInteger) = (Core.Intrinsics.ctpop_int(x) % Int)::Int

# base/intfuncs.jl:624
ispow2(x::Integer) = x > 0 && count_ones(x) == 1

# Calls
println(ispow2(0))
println(ispow2(1))
println(ispow2(-1))
println(ispow2(2))
println(ispow2(-7))
println(ispow2(42))
println(ispow2(typemin(Int)))
println(ispow2(typemax(Int)))
