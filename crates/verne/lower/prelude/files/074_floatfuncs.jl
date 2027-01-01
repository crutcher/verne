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

#@ base/floatfuncs.jl:82-88
function _round_invstep(x, invstep, r::RoundingMode)
    y = round(x * invstep, r) / invstep
    if !isfinite(y)
        return x
    end
    return y
end

#@ base/floatfuncs.jl:92-98
function _round_invstepsqrt(x, invstepsqrt, r::RoundingMode)
    y = round((x * invstepsqrt) * invstepsqrt, r) / invstepsqrt / invstepsqrt
    if !isfinite(y)
        return x
    end
    return y
end

#@ base/floatfuncs.jl:101-114
function _round_step(x, step, r::RoundingMode)
    # TODO: use div with rounding mode
    y = round(x / step, r) * step
    if !isfinite(y)
        if x > 0
            return (r == RoundUp ? oftype(x, Inf) : zero(x))
        elseif x < 0
            return (r == RoundDown ? -oftype(x, Inf) : -zero(x))
        else
            return x
        end
    end
    return y
end

#@ base/floatfuncs.jl:116-130
function _round_digits(x, r::RoundingMode, digits::Integer, base)
    fx = float(x)
    if digits >= 0
        invstep = oftype(fx, base)^digits
        if isfinite(invstep)
            return _round_invstep(fx, invstep, r)
        else
            invstepsqrt = oftype(fx, base)^oftype(fx, digits/2)
            return _round_invstepsqrt(fx, invstepsqrt, r)
        end
    else
        step = oftype(fx, base)^-digits
        return _round_step(fx, step, r)
    end
end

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

#@ base/floatfuncs.jl:145-148
function _round_sigdigits(x, r::RoundingMode, sigdigits::Integer, base)
    h = hidigit(x, base)
    _round_digits(x, r, sigdigits-h, base)
end

#@ base/floatfuncs.jl:230-237
function isapprox(x::Number, y::Number;
                  atol::Number=zero(real(x)), rtol::Real=rtoldefault(x,y,atol),
                  nans::Bool=false, norm::Function=abs)
    x′, y′ = promote(x, y) # to avoid integer overflow
    x == y ||
        (isfinite(x) && isfinite(y) && norm(x-y) <= max(atol, rtol*max(norm(x′), norm(y′)))) ||
         (nans && isnan(x) && isnan(y))
end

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

#@ base/floatfuncs.jl:289-303
function isapprox(x::Integer, y::Integer;
                  atol::Real=0, rtol::Real=rtoldefault(x,y,atol),
                  nans::Bool=false, norm::Function=abs)
    if norm === abs
        atol < 1 && rtol == 0 && return x == y
        # Check equality before forming the bound, since Inf * 0 is NaN.
        x == y && return true
        # uabs handles typemin and avoids signed/unsigned promotion.
        b, overflowed = _scaled_rtol(rtol, max(uabs(x), uabs(y)))
        # Overflow implies rtol >= 2, hence rtol * max(|x|, |y|) >= |x - y|.
        return overflowed || _uabsdiff_le(x, y, max(atol, b))
    end
    return x == y ||
        norm(_uabsdiff(x, y)) <= max(atol, rtol*max(norm(uabs(x)), norm(uabs(y))))
end

#@ base/floatfuncs.jl:315-315
isapprox(y; kwargs...) = x -> isapprox(x, y; kwargs...)

#@ base/floatfuncs.jl:317-317
const ≈ = isapprox

#@ base/floatfuncs.jl:323-323
≉(args...; kws...) = !≈(args...; kws...)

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
