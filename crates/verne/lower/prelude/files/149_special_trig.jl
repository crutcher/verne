# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/trig.jl:1217-1217
fastabs(x::Number) = abs(x)

#@ base/special/trig.jl:1218-1218
fastabs(z::Complex) = abs(real(z)) + abs(imag(z))

#@ base/special/trig.jl:1221-1221
isinf_real(x::Real) = isinf(x)

#@ base/special/trig.jl:1222-1222
isinf_real(x::Complex) = isinf(real(x)) && isfinite(imag(x))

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

#@ base/special/trig.jl:1239-1240
@inline _sinc(x::Union{T,Complex{T}}) where {T<:Union{Float32,Float64}} =
    fastabs(x) < _sinc_threshold(T) ? evalpoly(x^2, (T(1), -T(pi)^2/6, T(pi)^4/120)) : isinf_real(x) ? zero(x) : sinpi(x)/(pi*x)

#@ base/special/trig.jl:1241-1241
_sinc(x::Float16) = Float16(_sinc(Float32(x)))

#@ base/special/trig.jl:1242-1242
_sinc(x::ComplexF16) = ComplexF16(_sinc(ComplexF32(x)))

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

#@ base/special/trig.jl:1333-1366
function _cos_cardinal_eval(x::AbstractFloat, polynomials_close_to_origin::NTuple)
    function choose_poly(a::AbstractFloat, polynomials_close_to_origin::NTuple{2})
        ((b1, p0), (_, p1)) = polynomials_close_to_origin
        if a ≤ b1
            p0
        else
            p1
        end
    end
    function choose_poly(a::AbstractFloat, polynomials_close_to_origin::NTuple{4})
        ((b1, p0), (b2, p1), (b3, p2), (_, p3)) = polynomials_close_to_origin
        if a ≤ b2  # hardcoded binary search
            if a ≤ b1
                p0
            else
                p1
            end
        else
            if a ≤ b3
                p2
            else
                p3
            end
        end
    end
    a = abs(x)
    if (polynomials_close_to_origin !== ()) && (a ≤ polynomials_close_to_origin[end][1])
        x * evalpoly(x * x, choose_poly(a, polynomials_close_to_origin))
    elseif isinf(x)
        typeof(x)(0)
    else
        _cosc_generic(x)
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

#@ base/special/trig.jl:1395-1397
_cosc(x::ComplexF64) =
    fastabs(x) < 0.14 ? x*evalpoly(x^2, (-3.289868133696453, 3.2469697011334144, -1.1445109447325053, 0.2091827825412384, -0.023460810354558236, 0.001781145516372852)) :
    isinf_real(x) ? zero(x) : _cosc_generic(x)

#@ base/special/trig.jl:1398-1400
_cosc(x::ComplexF32) =
    fastabs(x) < 0.26f0 ? x*evalpoly(x^2, (-3.289868f0, 3.2469697f0, -1.144511f0, 0.20918278f0)) :
    isinf_real(x) ? zero(x) : _cosc_generic(x)

#@ base/special/trig.jl:1401-1401
_cosc(x::Float16) = Float16(_cosc(Float32(x)))

#@ base/special/trig.jl:1402-1402
_cosc(x::ComplexF16) = ComplexF16(_cosc(ComplexF32(x)))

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

#@ base/special/trig.jl:1568-1585 made 1582 in Math
acscd(x) = rad2deg.(acsc(x))

#@ base/special/trig.jl:1568-1585 made 1582 in Math
acotd(x) = rad2deg.(acot(x))

#@ base/special/trig.jl:1600-1600
atand(y)    = rad2deg.(atan(y))

#@ base/special/trig.jl:1601-1601
atand(y, x) = rad2deg.(atan(y,x))

#@ base/special/trig.jl:1604-1606 made 1605 in Math
sind(x::Float16) = if isinf(x)
        throw_finite_domainerror(:sind, x)
    else
        Float16(sind(Float32(x)))
    end

#@ base/special/trig.jl:1604-1606 made 1605 in Math
cosd(x::Float16) = if isinf(x)
        throw_finite_domainerror(:cosd, x)
    else
        Float16(cosd(Float32(x)))
    end

#@ base/special/trig.jl:1604-1606 made 1605 in Math
tand(x::Float16) = if isinf(x)
        throw_finite_domainerror(:tand, x)
    else
        Float16(tand(Float32(x)))
    end

#@ base/special/trig.jl:1607-1609 made 1608 in Math
asind(x::Float16) = Float16(asind(Float32(x)))

#@ base/special/trig.jl:1607-1609 made 1608 in Math
acosd(x::Float16) = Float16(acosd(Float32(x)))

#@ base/special/trig.jl:1607-1609 made 1608 in Math
asecd(x::Float16) = Float16(asecd(Float32(x)))

#@ base/special/trig.jl:1607-1609 made 1608 in Math
acscd(x::Float16) = Float16(acscd(Float32(x)))

#@ base/special/trig.jl:1607-1609 made 1608 in Math
acotd(x::Float16) = Float16(acotd(Float32(x)))

#@ base/special/trig.jl:1607-1609 made 1608 in Math
atand(x::Float16) = Float16(atand(Float32(x)))

#@ base/special/trig.jl:1610-1610
atand(y::Float16, x::Float16) = Float16(atand(Float32(y), Float32(x)))
