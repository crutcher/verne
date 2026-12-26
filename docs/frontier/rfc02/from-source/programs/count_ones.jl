# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0337 is one program asking for count_ones.
# which on the original calls selected int.jl:479.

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

# Calls
println(count_ones(0))
println(count_ones(1))
println(count_ones(-1))
println(count_ones(2))
println(count_ones(-7))
println(count_ones(42))
println(count_ones(typemin(Int)))
println(count_ones(typemax(Int)))
