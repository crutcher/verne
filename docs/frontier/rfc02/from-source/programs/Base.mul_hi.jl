# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0327 is one program asking for Base.mul_hi.
# which on the original calls selected int.jl:123.

# base/operators.jl:960
widen(x::T) where {T} = convert(widen(T), x)

# base/int.jl:918
widen(::Type{Int64}) = Int128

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

# base/int.jl:573
top_set_bit(x::BitInteger) = 8sizeof(x) - leading_zeros(x)

# base/int.jl:123-125
# In Main, Base.top_set_bit → top_set_bit.
function mul_hi(a::T, b::T) where {T<:Integer}
    ((widen(a)*b) >>> top_set_bit(-1 % T)) % T
end

# Calls
println(mul_hi(-2, 5))
println(mul_hi(0, 1))
println(mul_hi(1, 1))
println(mul_hi(6, -4))
println(mul_hi(7, 3))
println(mul_hi(36, 24))
println(mul_hi(-8, -3))
