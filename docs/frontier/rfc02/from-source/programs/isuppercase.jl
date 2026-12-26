# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0970 is one program asking for isuppercase.
# which on the original calls selected strings/unicode.jl:458.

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

# base/int.jl:505
# In Main, cttz_int → Core.Intrinsics.cttz_int.
trailing_zeros(x::BitInteger) = (Core.Intrinsics.cttz_int(x) % Int)::Int

# base/char.jl:111-117
# In Main, bitcast → Core.Intrinsics.bitcast.
function ismalformed(c::Char)
    u = Core.Intrinsics.bitcast(UInt32, c)
    l1 = leading_ones(u) << 3
    t0 = trailing_zeros(u) & 56
    (l1 == 8) | (l1 + t0 > 32) |
    (((u & 0x00c0c0c0) ⊻ 0x00808080) >> t0 != 0)
end

# base/char.jl:184-192
# In Main, @constprop → Base.@constprop, @assume_effects → Base.@assume_effects, bitcast → Core.Intrinsics.bitcast.
Base.@constprop :aggressive Base.@assume_effects :nothrow :foldable function unsafe_codepoint(c::Char)
    u = Core.Intrinsics.bitcast(UInt32, c)
    u < 0x80000000 && return u >> 24
    l1 = leading_ones(u)
    t0 = trailing_zeros(u) & 56
    u &= 0xffffffff >> l1
    u >>= t0
    return ((u & 0x0000007f) >> 0) | ((u & 0x00007f00) >> 2) | ((u & 0x007f0000) >> 4) | ((u & 0x7f000000) >> 6)
end

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:44
iszero(x) = x == zero(x) # fallback method

# base/strings/unicode.jl:458-463
# In Main, @assume_effects → Base.@assume_effects.
function isuppercase(c::AbstractChar)
    # `unsafe_codepoint` is sound here because of the `ismalformed` guard;
    # this lets the compiler infer `:nothrow` for `isuppercase(::Char)`.
    ismalformed(c) ? false :
        !iszero(Base.@assume_effects :foldable :nothrow @ccall utf8proc_isupper(unsafe_codepoint(c)::UInt32)::Cint)
end

# Calls
println(isuppercase('a'))
println(isuppercase('Z'))
println(isuppercase('0'))
println(isuppercase('é'))
println(isuppercase('β'))
println(isuppercase('!'))
