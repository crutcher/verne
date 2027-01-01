# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/trig.jl:934-957
function sinpi(_x::T) where T<:IEEEFloat
    x = abs(_x)
    if !isfinite(x)
        isnan(x) && return x
        return throw_finite_domainerror(:sinpi, x)
    end
    # For large x, answers are all 1 or zero.
    x >= maxintfloat(T) && return copysign(zero(T), _x)

    # reduce to interval [0, 0.5]
    n = round(2*x)
    rx = float(muladd(T(-.5), n, x))
    n = Int64(n) & 3
    if n==0
        res = sinpi_kernel(rx)
    elseif n==1
        res = cospi_kernel(rx)
    elseif n==2
        res = zero(T)-sinpi_kernel(rx)
    else
        res = zero(T)-cospi_kernel(rx)
    end
    return ifelse(signbit(_x), -res, res)
end

#@ base/special/trig.jl:968-990
function cospi(x::T) where T<:IEEEFloat
    x = abs(x)
    if !isfinite(x)
        isnan(x) && return x
        return throw_finite_domainerror(:cospi, x)
    end
    # For large x, answers are all 1 or zero.
    x >= maxintfloat(T) && return one(T)

    # reduce to interval [0, 0.5]
    n = round(2*x)
    rx = float(muladd(T(-.5), n, x))
    n = Int64(n) & 3
    if n==0
        return cospi_kernel(rx)
    elseif n==1
        return zero(T)-sinpi_kernel(rx)
    elseif n==2
        return zero(T)-cospi_kernel(rx)
    else
        return sinpi_kernel(rx)
    end
end

#@ base/special/trig.jl:1005-1030
function sincospi(_x::T) where T<:IEEEFloat
    x = abs(_x)
    if !isfinite(x)
        isnan(x) && return x, x
        return throw_finite_domainerror(:sincospi, x)
    end
    # For large x, answers are all 1 or zero.
    x >= maxintfloat(T) && return (copysign(zero(T), _x), one(T))

    # reduce to interval [0, 0.5]
    n = round(2*x)
    rx = float(muladd(T(-.5), n, x))
    n = Int64(n) & 3
    si, co = sinpi_kernel(rx),cospi_kernel(rx)
    if n==0
        si, co = si, co
    elseif n==1
        si, co  = co, zero(T)-si
    elseif n==2
        si, co  = zero(T)-si, zero(T)-co
    else
        si, co  = zero(T)-co, si
    end
    si = ifelse(signbit(_x), -si, si)
    return si, co
end

#@ base/special/trig.jl:1044-1072
function tanpi(_x::T) where T<:IEEEFloat
    # This is modified from sincospi.
    # Would it be faster or more accurate to make a tanpi_kernel?
    x = abs(_x)
    if !isfinite(x)
        isnan(x) && return x
        return throw_finite_domainerror(:tanpi, x)
    end
    # For large x, answers are all zero.
    # All integer values for floats larger than maxintfloat are even.
    x >= maxintfloat(T) && return copysign(zero(T), _x)

    # reduce to interval [0, 0.5]
    n = round(2*x)
    rx = float(muladd(T(-.5), n, x))
    n = Int64(n) & 3
    si, co = sinpi_kernel_wide(rx), cospi_kernel_wide(rx)
    if n==0
        si, co = si, co
    elseif n==1
        si, co  = co, zero(T)-si
    elseif n==2
        si, co  = zero(T)-si, zero(T)-co
    else
        si, co  = zero(T)-co, si
    end
    si = ifelse(signbit(_x), -si, si)
    return float(T)(si / co)
end

#@ base/special/trig.jl:1074-1074
sinpi(x::Integer) = x >= 0 ? zero(float(x)) : -zero(float(x))

#@ base/special/trig.jl:1075-1075
cospi(x::Integer) = isodd(x) ? -one(float(x)) : one(float(x))

#@ base/special/trig.jl:1076-1077
tanpi(x::Integer) = x >= 0 ? (isodd(x) ? -zero(float(x)) : zero(float(x))) :
                             (isodd(x) ? zero(float(x)) : -zero(float(x)))

#@ base/special/trig.jl:1078-1078
sincospi(x::Integer) = (sinpi(x), cospi(x))

#@ base/special/trig.jl:1079-1079
sinpi(x::AbstractFloat) = sin(pi*x)

#@ base/special/trig.jl:1080-1080
cospi(x::AbstractFloat) = cos(pi*x)

#@ base/special/trig.jl:1081-1081
sincospi(x::AbstractFloat) = sincos(pi*x)

#@ base/special/trig.jl:1082-1082
tanpi(x::AbstractFloat) = tan(pi*x)

#@ base/special/trig.jl:1217-1217
fastabs(x::Number) = abs(x)

#@ base/special/trig.jl:1221-1221
isinf_real(x::Real) = isinf(x)

#@ base/special/trig.jl:1223-1223
isinf_real(x::Number) = false

#@ base/special/trig.jl:1234-1234
sinc(x::Number) = _sinc(float(x))

#@ base/special/trig.jl:1235-1235
sinc(x::Integer) = iszero(x) ? one(x) : zero(x)

#@ base/special/trig.jl:1236-1236
_sinc(x::Number) = iszero(x) ? one(x) : isinf_real(x) ? zero(x) : sinpi(x)/(pi*x)

#@ base/special/trig.jl:1237-1237
_sinc_threshold(::Type{Float64}) = 0.001

#@ base/special/trig.jl:1238-1238
_sinc_threshold(::Type{Float32}) = 0.05f0

#@ base/special/trig.jl:1241-1241
_sinc(x::Float16) = Float16(_sinc(Float32(x)))

#@ base/special/trig.jl:1254-1254
cosc(x::Number) = _cosc(float(x))

#@ base/special/trig.jl:1255-1258
function _cosc_generic(x)
    pi_x = pi * x
    (pi_x*cospi(x)-sinpi(x))/(pi_x*x)
end

#@ base/special/trig.jl:1259-1281
function _cosc(x::Number)
    # naive cosc formula is susceptible to catastrophic
    # cancellation error near x=0, so we use the Taylor series
    # for small enough |x|.
    if fastabs(x) < 0.5
        # generic Taylor series: π ∑ (-1)^n (πx)^{2n-1}/a(n) where
        # a(n) = (1+2n)*(2n-1)! (= OEIS A174549)
        s = (term = -(π*x))/3
        iszero(s) && return s  # preserve floating-point signed zero
        π²x² = term^2
        ε = eps(fastabs(term)) # error threshold to stop sum
        n = 1
        while true
            n += 1
            term *= π²x²/((1-2n)*(2n-2))
            s += (δs = term/(1+2n))
            fastabs(δs) ≤ ε && break
        end
        return π*s
    else
        return isinf_real(x) ? zero(x) : _cosc_generic(x)
    end
end

#@ base/special/trig.jl:1384-1391
function _cosc(x::Union{Float32, Float64})
    if x isa Float32
        pols = _cosc_f32
    else
        pols = _cosc_f64
    end
    _cos_cardinal_eval(x, pols)
end

#@ base/special/trig.jl:1401-1401
_cosc(x::Float16) = Float16(_cosc(Float32(x)))

#@ base/special/trig.jl:1404-1433 made 1417 in Math
sec(z::Number) = inv(cos(z))

#@ base/special/trig.jl:1404-1433 made 1424 in Math
sech(z::Number) = inv(cosh(z))

#@ base/special/trig.jl:1404-1433 made 1431 in Math
secd(z::Number) = inv(cosd(z))

#@ base/special/trig.jl:1404-1433 made 1417 in Math
csc(z::Number) = inv(sin(z))

#@ base/special/trig.jl:1404-1433 made 1424 in Math
csch(z::Number) = inv(sinh(z))

#@ base/special/trig.jl:1404-1433 made 1431 in Math
cscd(z::Number) = inv(sind(z))

#@ base/special/trig.jl:1404-1433 made 1417 in Math
cot(z::Number) = inv(tan(z))

#@ base/special/trig.jl:1404-1433 made 1424 in Math
coth(z::Number) = inv(tanh(z))

#@ base/special/trig.jl:1404-1433 made 1431 in Math
cotd(z::Number) = inv(tand(z))

#@ base/special/trig.jl:1435-1452 made 1445 in Math
asec(y::Number) = acos(inv(y))

#@ base/special/trig.jl:1435-1452 made 1450 in Math
asech(y::Number) = acosh(inv(y))

#@ base/special/trig.jl:1435-1452 made 1445 in Math
acsc(y::Number) = asin(inv(y))

#@ base/special/trig.jl:1435-1452 made 1450 in Math
acsch(y::Number) = asinh(inv(y))

#@ base/special/trig.jl:1435-1452 made 1445 in Math
acot(y::Number) = atan(inv(y))

#@ base/special/trig.jl:1435-1452 made 1450 in Math
acoth(y::Number) = atanh(inv(y))

#@ base/special/trig.jl:1456-1469
function deg2rad_ext(x::Float64)
    m = 0.017453292519943295
    m_hi = 0.01745329238474369
    m_lo = 1.3519960527851425e-10

    u = 134217729.0*x # 0x1p27 + 1
    x_hi = u-(u-x)
    x_lo = x-x_hi

    y_hi = m*x
    y_lo = x_hi * m_lo + (x_lo* m_hi + ((x_hi*m_hi-y_hi) + x_lo*m_lo))

    DoubleFloat64(y_hi,y_lo)
end

#@ base/special/trig.jl:1470-1470
deg2rad_ext(x::Float32) = DoubleFloat32(deg2rad(Float64(x)))

#@ base/special/trig.jl:1471-1471
deg2rad_ext(x::Real) = deg2rad(x) # Fallback

#@ base/special/trig.jl:1473-1502
function sind(x::Real)
    if isinf(x)
        return throw_finite_domainerror(:sind, x)
    elseif isnan(x)
        return x
    end

    rx = copysign(float(rem(x,360)),x)
    arx = abs(rx)

    if rx == zero(rx)
        return rx
    elseif arx < oftype(rx,45)
        return sin_kernel(deg2rad_ext(rx))
    elseif arx <= oftype(rx,135)
        y = deg2rad_ext(oftype(rx,90) - arx)
        return copysign(cos_kernel(y),rx)
    elseif arx == oftype(rx,180)
        return copysign(zero(rx),rx)
    elseif arx < oftype(rx,225)
        y = deg2rad_ext((oftype(rx,180) - arx)*sign(rx))
        return sin_kernel(y)
    elseif arx <= oftype(rx,315)
        y = deg2rad_ext(oftype(rx,270) - arx)
        return -copysign(cos_kernel(y),rx)
    else
        y = deg2rad_ext(rx - copysign(oftype(rx,360),rx))
        return sin_kernel(y)
    end
end

#@ base/special/trig.jl:1504-1528
function cosd(x::Real)
    if isinf(x)
        return throw_finite_domainerror(:cosd, x)
    elseif isnan(x)
        return x
    end

    rx = abs(float(rem(x,360)))

    if rx <= oftype(rx,45)
        return cos_kernel(deg2rad_ext(rx))
    elseif rx < oftype(rx,135)
        y = deg2rad_ext(oftype(rx,90) - rx)
        return sin_kernel(y)
    elseif rx <= oftype(rx,225)
        y = deg2rad_ext(oftype(rx,180) - rx)
        return -cos_kernel(y)
    elseif rx < oftype(rx,315)
        y = deg2rad_ext(rx - oftype(rx,270))
        return sin_kernel(y)
    else
        y = deg2rad_ext(oftype(rx,360) - rx)
        return cos_kernel(y)
    end
end

#@ base/special/trig.jl:1530-1530
tand(x::Real) = sind(x) / cosd(x)

#@ base/special/trig.jl:1543-1543
sincosd(x) = (sind(x), cosd(x))

#@ base/special/trig.jl:1547-1547
sincosd(::Missing) = (missing, missing)

#@ base/special/trig.jl:1549-1566 made 1563 in Math
sind(x) = sin(deg2rad.(x))

#@ base/special/trig.jl:1549-1566 made 1563 in Math
cosd(x) = cos(deg2rad.(x))

#@ base/special/trig.jl:1549-1566 made 1563 in Math
tand(x) = tan(deg2rad.(x))

#@ base/special/trig.jl:1568-1585 made 1582 in Math
asind(x) = rad2deg.(asin(x))

#@ base/special/trig.jl:1568-1585 made 1582 in Math
acosd(x) = rad2deg.(acos(x))

#@ base/special/trig.jl:1568-1585 made 1582 in Math
asecd(x) = rad2deg.(asec(x))
