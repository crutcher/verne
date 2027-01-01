# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/floatfuncs.jl:5-5
copysign(x::Float64, y::Float64) = copysign_float(x, y)

#@ base/floatfuncs.jl:6-6
copysign(x::Float32, y::Float32) = copysign_float(x, y)

#@ base/floatfuncs.jl:7-7
copysign(x::Float32, y::Real) = copysign(x, Float32(y))

#@ base/floatfuncs.jl:8-8
copysign(x::Float64, y::Real) = copysign(x, Float64(y))

#@ base/floatfuncs.jl:10-10
flipsign(x::Float64, y::Float64) = bitcast(Float64, xor_int(bitcast(UInt64, x), and_int(bitcast(UInt64, y), 0x8000000000000000)))

#@ base/floatfuncs.jl:11-11
flipsign(x::Float32, y::Float32) = bitcast(Float32, xor_int(bitcast(UInt32, x), and_int(bitcast(UInt32, y), 0x80000000)))

#@ base/floatfuncs.jl:12-12
flipsign(x::Float32, y::Real) = flipsign(x, Float32(y))

#@ base/floatfuncs.jl:13-13
flipsign(x::Float64, y::Real) = flipsign(x, Float64(y))

#@ base/floatfuncs.jl:15-15
signbit(x::Float64) = signbit(bitcast(Int64, x))

#@ base/floatfuncs.jl:16-16
signbit(x::Float32) = signbit(bitcast(Int32, x))

#@ base/floatfuncs.jl:17-17
signbit(x::Float16) = signbit(bitcast(Int16, x))

#@ base/floatfuncs.jl:34-34
maxintfloat(::Type{Float64}) = 9007199254740992.

#@ base/floatfuncs.jl:35-35
maxintfloat(::Type{Float32}) = Float32(16777216.)

#@ base/floatfuncs.jl:36-36
maxintfloat(::Type{Float16}) = Float16(2048f0)

#@ base/floatfuncs.jl:37-37
maxintfloat(x::T) where {T<:AbstractFloat} = maxintfloat(T)

#@ base/floatfuncs.jl:46-46
maxintfloat(::Type{S}, ::Type{T}) where {S<:AbstractFloat, T<:Integer} = min(maxintfloat(S), S(typemax(T)))

#@ base/floatfuncs.jl:47-47
maxintfloat() = maxintfloat(Float64)

#@ base/floatfuncs.jl:48-48
maxintfloat(::Type{Union{}}, slurp...) = throw(MethodError(maxintfloat, (Union{}, slurp...)))

#@ base/floatfuncs.jl:49-49
maxintfloat(x, ::Type{Union{}}, slurp...) = throw(MethodError(maxintfloat, (x, Union{}, slurp...)))

#@ base/floatfuncs.jl:51-51
isinteger(x::AbstractFloat) = iszero(x - trunc(x)) # note: x == trunc(x) would be incorrect for x=Inf

#@ base/floatfuncs.jl:132-132
hidigit(x::Integer, base) = ndigits0z(x, base)

#@ base/floatfuncs.jl:133-142
function hidigit(x::AbstractFloat, base)
    iszero(x) && return 0
    if base == 10
        return 1 + floor(Int, log10(abs(x)))
    elseif base == 2
        return 1 + exponent(x)
    else
        return 1 + floor(Int, log(base, abs(x)))
    end
end

#@ base/floatfuncs.jl:143-143
hidigit(x::Real, base) = hidigit(float(x), base)

#@ base/floatfuncs.jl:244-244
_uabsdiff(x::Integer, y::Integer) = x < y ? y - x : x - y

#@ base/floatfuncs.jl:246-246
_uabsdiff(x::Bool, y::BitInteger) = _uabsdiff(oftype(y, x), y)

#@ base/floatfuncs.jl:247-247
_uabsdiff(x::BitInteger, y::Bool) = _uabsdiff(x, oftype(x, y))

#@ base/floatfuncs.jl:249-252
function _uabsdiff(x::BitUnsigned, y::BitUnsigned)
    lo, hi = minmax(x, y)
    return hi - lo
end

#@ base/floatfuncs.jl:253-257
function _uabsdiff(x::BitSigned, y::BitSigned)
    lo, hi = minmax(x, y)
    # Unsigned subtraction gives the exact distance even across zero.
    return unsigned(hi) - unsigned(lo)
end

#@ base/floatfuncs.jl:261-267
function _mixed_uabsdiff(x::BitSigned, y::BitUnsigned)
    U = promote_type(unsigned(typeof(x)), typeof(y))
    v, u = x % U, y % U
    d = ifelse(x < y, u - v, v - u)
    # For x < 0, the distance is |x| + y, which carries exactly when d < u.
    return -v, u, d, (x < 0) & (d < u)
end

#@ base/floatfuncs.jl:269-272
function _uabsdiff(x::BitSigned, y::BitUnsigned)
    m, u, d, carried = _mixed_uabsdiff(x, y)
    return carried ? widen(m) + widen(u) : d
end

#@ base/floatfuncs.jl:273-273
_uabsdiff(x::BitUnsigned, y::BitSigned) = _uabsdiff(y, x)

#@ base/floatfuncs.jl:275-275
_uabsdiff_le(x::Integer, y::Integer, b::Real) = _uabsdiff(x, y) <= b

#@ base/floatfuncs.jl:277-277
@noinline _widesum_le(m::T, u::T, b::Real) where {T<:BitUnsigned} = widen(m) + widen(u) <= b

#@ base/floatfuncs.jl:278-283
function _uabsdiff_le(x::BitSigned, y::BitUnsigned, b::Real)
    m, u, d, carried = _mixed_uabsdiff(x, y)
    # Widen only if both the distance and the bound exceed typemax(d).
    carried & (b > typemax(d)) && return _widesum_le(m, u, b)
    return (d <= b) & !carried
end

#@ base/floatfuncs.jl:284-284
_uabsdiff_le(x::BitUnsigned, y::BitSigned, b::Real) = _uabsdiff_le(y, x, b)

#@ base/floatfuncs.jl:286-286
_scaled_rtol(rtol::Real, scale::Integer) = (rtol * scale, false)

#@ base/floatfuncs.jl:287-287
_scaled_rtol(rtol::BitInteger, scale::BitInteger) = mul_with_overflow(promote(rtol, scale)...)

#@ base/floatfuncs.jl:326-326
rtoldefault(::Type{T}) where {T<:AbstractFloat} = sqrt(eps(T))

#@ base/floatfuncs.jl:327-327
rtoldefault(::Type{<:Real}) = 0

#@ base/floatfuncs.jl:330-334
function rtoldefault(::Type{T}) where {T<:Number}
    S = typeof(one(T))
    S === T && throw(MethodError(rtoldefault, (T,)))
    return rtoldefault(S)
end

#@ base/floatfuncs.jl:335-338
function rtoldefault(x::Union{T,Type{T}}, y::Union{S,Type{S}}, atol::Number) where {T<:Number,S<:Number}
    rtol = max(rtoldefault(real(T)),rtoldefault(real(S)))
    return atol > zero(atol) ? zero(rtol) : rtol
end

#@ base/floatfuncs.jl:349-349
function fma end

#@ base/floatfuncs.jl:350-361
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

#@ base/floatfuncs.jl:364-367
@inline function splitbits(x::Float64)
    hi = truncbits(x, 27)
    return hi, x-hi
end

#@ base/floatfuncs.jl:371-374
function two_mul(x::T, y::T) where {T<:Number}
    xy = x*y
    xy, fma(x, y, -xy)
end

#@ base/floatfuncs.jl:376-388
@assume_effects :consistent @inline function two_mul(x::Float64, y::Float64)
    if Core.Intrinsics.have_fma(Float64)
        xy = x*y
        return xy, fma_float(x, y, -xy)
    end
    # fma-free fallback; `fma_emulated` relies on this branch never calling `fma`
    xhi, xlo = splitbits(x)
    yhi, ylo = splitbits(y)
    xy = x*y
    ylohi, ylolo = splitbits(ylo)
    xylo = xlo*ylohi - (((xy - xhi*yhi) - xlo*yhi) - xhi*ylo) + ylolo*xlo
    return xy, xylo
end

#@ base/floatfuncs.jl:390-398
@assume_effects :consistent @inline function two_mul(x::T, y::T) where T<:Union{Float16, Float32}
    if Core.Intrinsics.have_fma(T)
        xy = x*y
        return xy, fma(x, y, -xy)
    end
    xy = widen(x)*y
    Txy = T(xy)
    return Txy, T(xy-Txy)
end

#@ base/floatfuncs.jl:403-411
@inline function fma_correction(abhi::Float64, ablo::Float64, c::Float64, r::Float64)
    e = (abs(abhi) > abs(c)) ? (abhi-r+c) : (c-r+abhi) # exact
    s = e + ablo
    serr = (abs(e) > abs(ablo)) ? (e-s+ablo) : (ablo-s+e) # exact
    if !iszero(serr) && iseven(reinterpret(UInt64, s))
        s = nextfloat(s, serr > 0 ? 1 : -1)
    end
    return s
end

#@ base/floatfuncs.jl:413-460
function fma_emulated(a::Float64, b::Float64,c::Float64)
    abhi, ablo = @inline two_mul(a, b)
    # two_mul is only exact if the low parts of a and b (and their product) don't underflow
    if !isfinite(abhi+c) || isless(abs(abhi), nextfloat(0x1p-969)) || isless(abs(a), 0x1p-969) || isless(abs(b), 0x1p-969)
        aandbfinite = isfinite(a) && isfinite(b)
        if !(isfinite(c) && aandbfinite)
            return aandbfinite ? c : abhi+c
        end
        (iszero(a) || iszero(b)) && return abhi+c
        # The checks above satisfy exponent's nothrow precondition
        bias = Math._exponent_finite_nonzero(a) + Math._exponent_finite_nonzero(b)
        c_denorm = ldexp(c, -bias)
        if isfinite(c_denorm)
            # rescale a and b to [1,2), equivalent to ldexp(a, -exponent(a))
            issubnormal(a) && (a *= 0x1p52)
            issubnormal(b) && (b *= 0x1p52)
            a = reinterpret(Float64, (reinterpret(UInt64, a) & ~Base.exponent_mask(Float64)) | Base.exponent_one(Float64))
            b = reinterpret(Float64, (reinterpret(UInt64, b) & ~Base.exponent_mask(Float64)) | Base.exponent_one(Float64))
            # If c underflowed when rescaled, it is far below every rounding boundary
            # of a*b, so only its sign matters (to break ties). Keep it nonzero.
            c = ldexp(c_denorm, bias) == c ? c_denorm : copysign(floatmin(Float64), c)
            abhi, ablo = two_mul(a, b)
            # abhi <= 4 -> isfinite(r)      (α)
            r = abhi+c
            # s ≈ 0                         (β)
            s = fma_correction(abhi, ablo, c, r)
            # α ⩓ β -> isfinite(sumhi)      (γ)
            sumhi = r+s
            # If result is subnormal, ldexp will cause double rounding because subnormals have fewer mantisa bits.
            # As such, we need to check whether round to even would lead to double rounding and manually round sumhi to avoid it.
            # This must be decided before rounding, which can carry the result to 0 or floatmin.
            # finite: See γ
            if !iszero(sumhi) && (bits_lost = -bias-Math._exponent_finite_nonzero(sumhi)-1022) > 0
                sumlo = r-sumhi+s
                sumhiInt = reinterpret(UInt64, sumhi)
                if (bits_lost != 1) ⊻ (sumhiInt&1 == 1)
                    sumhi = nextfloat(sumhi, cmp(sumlo, 0))
                end
            end
            return ldexp(sumhi, bias)
        end
        isinf(abhi) && signbit(c) == signbit(a*b) && return abhi
        # fall through
    end
    r = abhi+c
    s = fma_correction(abhi, ablo, c, r)
    return r+s
end
