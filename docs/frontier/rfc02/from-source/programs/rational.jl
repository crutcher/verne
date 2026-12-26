# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0089 is one program asking for //.
# which on the original calls selected rational.jl:91.

# base/rational.jl:9-15
struct Rational{T<:Integer} <: Real
    num::T
    den::T

    # Unexported inner constructor of Rational that bypasses all checks
    global unsafe_rational(::Type{T}, num, den) where {T} = new{T}(num, den)
end

# base/rational.jl:20-26
function checked_den(::Type{T}, num::T, den::T) where T<:Integer
    if signbit(den)
        den = checked_neg(den)
        num = checked_neg(num)
    end
    return unsafe_rational(T, num, den)
end

# base/rational.jl:31-46
function Rational{T}(num::Integer, den::Integer) where T<:Integer
    iszero(den) && iszero(num) && __throw_rational_argerror_zero(T)
    if T <: Union{Unsigned, Bool}
        # Throw InexactError if the result is negative.
        if !iszero(num) && (signbit(den) ⊻ signbit(num))
            throw(InexactError(:Rational, Rational{T}, num, den))
        end
        unum = uabs(num)
        uden = uabs(den)
        r_unum, r_uden = divgcd(unum, uden)
        return unsafe_rational(T, promote(T(r_unum), T(r_uden))...)
    else
        r_num, r_den = divgcd(num, den)
        return checked_den(T, promote(T(r_num), T(r_den))...)
    end
end

# base/rational.jl:48
Rational(n::T, d::T) where {T<:Integer} = Rational{T}(n, d)

# base/rational.jl:59-62
function divgcd(x::TX, y::TY)::Tuple{TX, TY} where {TX<:Integer, TY<:Integer}
    g = gcd(uabs(x), uabs(y))
    div(x,g), div(y,g)
end

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:44
iszero(x) = x == zero(x) # fallback method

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

# base/essentials.jl:720
unsigned(x::Int) = reinterpret(UInt, x)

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

# base/float.jl:236
uabs(x::BitSigned) = unsigned(abs(x))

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

# base/intfuncs.jl:53-64
# In Main, Base.checked_abs → checked_abs.
function gcd(a::T, b::T) where T<:BitInteger
    a == 0 && return checked_abs(b)
    b == 0 && return checked_abs(a)
    if a isa Signed && a == typemin(T)
        if a == b
            Base.__throw_gcd_overflow(a, b)
        else
            a, b = b, a
        end
    end
    return _gcd(a, b)
end

# base/intfuncs.jl:80-95
# In Main, @assume_effects → Base.@assume_effects.
Base.@assume_effects :terminates_locally function _gcd(ain::T, bin::T) where T<:BitInteger
    zb = trailing_zeros(bin)
    za = trailing_zeros(ain)
    a = abs(ain)
    b = abs(bin >> zb)
    k = min(za, zb)
    while a != 0
        a >>= za
        absd, diff = absdiff(a, b)
        za = trailing_zeros(diff)
        b = min(a, b)
        a = absd
    end
    r = b << k
    return r % T
end

# base/intfuncs.jl:68-71
function absdiff(x::T,y::T) where {T<:Unsigned}
    d = max(x,y) - min(x,y)
    d, d
end

# base/checked.jl:40
const UnsignedInt = Union{UInt8,UInt16,UInt32,UInt64,UInt128}

# base/checked.jl:100
checked_abs(x::UnsignedInt) = x

# base/int.jl:233
abs(x::Unsigned) = x

# base/promotion.jl:441
promote(x::T, y::T, zs::T...) where {T} = (x, y, zs...)

# base/int.jl:183
signbit(x::Integer) = x < 0

# base/checked.jl:39
const SignedInt = Union{Int8,Int16,Int32,Int64,Int128}

# base/checked.jl:75-77
function checked_neg(x::T) where T<:Integer
    checked_sub(T(0), x)
end

# base/checked.jl:157
# In Main, checked_ssub_int → Core.Intrinsics.checked_ssub_int.
sub_with_overflow(x::T, y::T) where {T<:SignedInt}   = Core.Intrinsics.checked_ssub_int(x, y)

# base/checked.jl:168-173
function checked_sub(x::T, y::T) where T<:Integer
    @inline
    z, b = sub_with_overflow(x, y)
    b && throw_overflowerr_binaryop(:-, x, y)
    z
end

# base/rational.jl:91
//(n::Integer,  d::Integer) = Rational(n,d)

# Calls
v0 = //(0, 1)
println((v0.num, v0.den))
v1 = //(1, 2)
println((v1.num, v1.den))
v2 = //(2, 4)
println((v2.num, v2.den))
v3 = //(-1, 3)
println((v3.num, v3.den))
v4 = //(3, -2)
println((v4.num, v4.den))
v5 = //(1, 0)
println((v5.num, v5.den))
