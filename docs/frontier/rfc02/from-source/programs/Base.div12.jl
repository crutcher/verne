# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0787 is one program asking for Base.div12.
# which on the original calls selected twiceprecision.jl:146.

# base/twiceprecision.jl:48-51
function canonicalize2(big, little)
    h = big+little
    h, (big - h) + little
end

# base/float.jl:107-123
sign_mask(::Type{Float64}) =        0x8000_0000_0000_0000
exponent_mask(::Type{Float64}) =    0x7ff0_0000_0000_0000
exponent_one(::Type{Float64}) =     0x3ff0_0000_0000_0000
exponent_half(::Type{Float64}) =    0x3fe0_0000_0000_0000
significand_mask(::Type{Float64}) = 0x000f_ffff_ffff_ffff

sign_mask(::Type{Float32}) =        0x8000_0000
exponent_mask(::Type{Float32}) =    0x7f80_0000
exponent_one(::Type{Float32}) =     0x3f80_0000
exponent_half(::Type{Float32}) =    0x3f00_0000
significand_mask(::Type{Float32}) = 0x007f_ffff

sign_mask(::Type{Float16}) =        0x8000
exponent_mask(::Type{Float16}) =    0x7c00
exponent_one(::Type{Float16}) =     0x3c00
exponent_half(::Type{Float16}) =    0x3800
significand_mask(::Type{Float16}) = 0x03ff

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

# base/int.jl:547
trailing_ones(x::Integer) = trailing_zeros(~x)

# base/float.jl:127-138
for T in (Float16, Float32, Float64)
    sb = trailing_ones(significand_mask(T))
    em = exponent_mask(T)
    eb = Int(exponent_one(T) >> sb)
    @eval significand_bits(::Type{$T}) = $(sb)
    @eval exponent_bits(::Type{$T}) = $(sizeof(T)*8 - sb - 1)
    @eval exponent_bias(::Type{$T}) = $(eb)
    # maximum float exponent
    @eval exponent_max(::Type{$T}) = $(Int(em >> sb) - eb - 1)
    # maximum float exponent without bias
    @eval exponent_raw_max(::Type{$T}) = $(Int(em >> sb))
end

# base/float.jl:3
const IEEEFloat = Union{Float16, Float32, Float64}

# base/essentials.jl:544-550
# In Main, @_foldable_meta → Base.@_foldable_meta.
function unwrap_unionall(@nospecialize(a))
    Base.@_foldable_meta
    while isa(a,UnionAll)
        a = a.body
    end
    return a
end

# base/runtime_internals.jl:890-896
# In Main, @_total_meta → Base.@_total_meta.
function isprimitivetype(@nospecialize t)
    Base.@_total_meta
    t = unwrap_unionall(t)
    # TODO: what to do for `Union`?
    isa(t, DataType) || return false
    return (t.flags & 0x0080) == 0x0080
end

# base/essentials.jl:787-794
# In Main, bitcast → Core.Intrinsics.bitcast.
function reinterpret(::Type{Out}, x) where {Out}
    @inline
    if isprimitivetype(Out) && isprimitivetype(typeof(x))
        return Core.Intrinsics.bitcast(Out, x)
    end
    # only available when Base is fully loaded.
    return _reinterpret(Out, x)
end

# base/math.jl:1080-1097
function frexp(x::T) where T<:IEEEFloat
    xu = reinterpret(Unsigned, x)
    xs = xu & ~sign_mask(T)
    xs >= exponent_mask(T) && return x, 0 # NaN or Inf
    # use `% Int` instead of `Int(...)` to preserve `:nothrow` (after masking the sign
    # bit, xs >> significand_bits(T) is at most 2^exponent_bits(T)-1, which always fits in Int)
    k = (xs >> significand_bits(T)) % Int
    if k == 0 # x is subnormal
        xs == 0 && return x, 0 # +-0
        m = leading_zeros(xs) - exponent_bits(T)
        xs <<= unsigned(m)
        xu = xs | (xu & sign_mask(T))
        k = 1 - m
    end
    k -= (exponent_bias(T) - 1)
    xu = (xu & ~exponent_mask(T)) | exponent_half(T)
    return reinterpret(T, xu), k
end

# base/float.jl:101
reinterpret(::Type{Unsigned}, x::Float32) = reinterpret(UInt32, x)

# base/float.jl:1138
uinttype(::Type{Float32}) = UInt32

# base/essentials.jl:720
unsigned(x::Int) = reinterpret(UInt, x)

# base/math.jl:874-917
function ldexp(x::T, e::Integer) where T<:IEEEFloat
    xu = reinterpret(Unsigned, x)
    xs = xu & ~sign_mask(T)
    xs >= exponent_mask(T) && return x # NaN or Inf
    k = (xs >> significand_bits(T)) % Int
    if k == 0 # x is subnormal
        xs == 0 && return x # +-0
        m = leading_zeros(xs) - exponent_bits(T)
        ys = xs << unsigned(m)
        xu = ys | (xu & sign_mask(T))
        k = 1 - m
        # underflow, otherwise may have integer underflow in the following n + k
        e < -50000 && return flipsign(T(0.0), x)
    end
    # For cases where e of an Integer larger than Int make sure we properly
    # overflow/underflow; this is optimized away otherwise.
    if e > typemax(Int)
        return flipsign(T(Inf), x)
    elseif e < typemin(Int)
        return flipsign(T(0.0), x)
    end
    n = e % Int
    k = k +% n
    # overflow, if k is larger than maximum possible exponent
    if k >= exponent_raw_max(T)
        return flipsign(T(Inf), x)
    end
    if k > 0 # normal case
        xu = (xu & ~exponent_mask(T)) | (rem(k, uinttype(T)) << significand_bits(T))
        return reinterpret(T, xu)
    else # subnormal case
        # results with k == -significand_bits(T) are at least nextfloat(zero(T))/2, so may round up
        if k <= -significand_bits(T) - 1 # underflow
            # overflow, for the case of integer overflow in n + k
            e > 50000 && return flipsign(T(Inf), x)
            return flipsign(T(0.0), x)
        end
        k += significand_bits(T) + 1
        # z = T(2.0) ^ (-significand_bits(T) - 1)
        z = reinterpret(T, rem(exponent_bias(T)-significand_bits(T)-1, uinttype(T)) << significand_bits(T))
        xu = (xu & ~exponent_mask(T)) | (rem(k, uinttype(T)) << significand_bits(T))
        return z*reinterpret(T, xu)
    end
end

# base/floatfuncs.jl:11
# In Main, bitcast → Core.Intrinsics.bitcast, xor_int → Core.Intrinsics.xor_int, and_int → Core.Intrinsics.and_int.
flipsign(x::Float32, y::Float32) = Core.Intrinsics.bitcast(Float32, Core.Intrinsics.xor_int(Core.Intrinsics.bitcast(UInt32, x), Core.Intrinsics.and_int(Core.Intrinsics.bitcast(UInt32, y), 0x80000000)))

# base/int.jl:93
# In Main, add_int → Core.Intrinsics.add_int.
(+%)(x::T, y::T) where {T<:BitInteger} = Core.Intrinsics.add_int(x, y)

# base/float.jl:702
isnan(x::AbstractFloat) = (x != x)::Bool

# base/float.jl:705
isfinite(x::AbstractFloat) = !(isnan(x - x)::Bool)

# base/float.jl:692
# In Main, abs_float → Core.Intrinsics.abs_float.
abs(x::IEEEFloat) = Core.Intrinsics.abs_float(x)

# base/number.jl:22
isinteger(x::Integer) = true

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:44
iszero(x) = x == zero(x) # fallback method

# base/int.jl:181
iseven(n::Real) = isinteger(n) && iszero(rem(Integer(n), 2))

# base/number.jl:405
one(::Type{T}) where {T<:Number} = convert(T,1)

# base/number.jl:406
one(x::T) where {T<:Number} = one(T)

# base/int.jl:183
signbit(x::Integer) = x < 0

# base/essentials.jl:894
ifelse(condition::Bool, x, y) = Core.ifelse(condition, x, y)

# base/floatfuncs.jl:350-361
function fma_emulated(a::T, b::T, c::T) where {T<:Union{Float16, Float32}}
    W = widen(T)
    ab = W(a) * b # exact
    res = ab + c
    bb = res - ab
    err = (ab - (res - bb)) + (c - bb) # exact error of ab + c (TwoSum)
    # Round res to odd, so that rounding it to T (which has at least 2 fewer bits) is correct
    u = reinterpret(Unsigned, res)
    adjust = (abs(err) > 0) & iseven(u) # false if err is zero or NaN (from Inf/NaN inputs)
    u += ifelse(adjust, ifelse(signbit(err) == signbit(res), one(u), -one(u)), zero(u))
    return T(reinterpret(W, u))
end

# base/floatfuncs.jl:464-466
# In Main, @assume_effects → Base.@assume_effects, fma_float → Core.Intrinsics.fma_float.
Base.@assume_effects :consistent function fma(x::T, y::T, z::T) where {T<:IEEEFloat}
    Core.Intrinsics.have_fma(T) ? Core.Intrinsics.fma_float(x,y,z) : fma_emulated(x,y,z)
end

# base/floatfuncs.jl:15
# In Main, bitcast → Core.Intrinsics.bitcast.
signbit(x::Float64) = signbit(Core.Intrinsics.bitcast(Int64, x))

# base/float.jl:100
reinterpret(::Type{Unsigned}, x::Float64) = reinterpret(UInt64, x)

# base/float.jl:482
widen(::Type{Float32}) = Float64

# base/twiceprecision.jl:146-154
function div12(x::T, y::T) where {T<:AbstractFloat}
    # We lose precision if any intermediate calculation results in a subnormal.
    # To prevent this from happening, standardize the values.
    xs, xe = frexp(x)
    ys, ye = frexp(y)
    r = xs / ys
    rh, rl = canonicalize2(r, -fma(r, ys, -xs)/ys)
    ifelse(iszero(r) | !isfinite(r), (r, r), (ldexp(rh, xe-ye), ldexp(rl, xe-ye)))
end

# Calls
println(div12(0.0f0, 1.0f0))
println(div12(1.0f0, 3.0f0))
println(div12(2.0f0, 1.0f0))
println(div12(3.5f0, 2.5f0))
println(div12(-1.0f0, 2.0f0))
