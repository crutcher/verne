# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/special/trig.jl:4-7
struct DoubleFloat64
    hi::Float64
    lo::Float64
end

#@ base/special/trig.jl:8-10
struct DoubleFloat32
    hi::Float64
end

#@ base/special/trig.jl:84-84
@inline sin_kernel(x::Float32) = sin_kernel(DoubleFloat32(x))

#@ base/special/trig.jl:152-152
cos_kernel(x::Float32) = cos_kernel(DoubleFloat32(x))

#@ base/special/trig.jl:174-200
function sincos(x::T) where T<:Union{Float32, Float64}
    if abs(x) < T(pi)/4
        if x == zero(T)
            return x, one(T)
        end
        return sincos_kernel(x)
    elseif isnan(x)
        return x, x
    elseif isinf(x)
        return throw_finite_domainerror(:sincos, x)
    end
    n, y = rem_pio2_kernel(x)
    n = n&3
    # calculate both kernels at the reduced y...
    si, co = sincos_kernel(y)
    # ... and use the same selection scheme as above: (sin, cos, -sin, -cos) for
    # sin and (cos, -sin, -cos, sin) for cos
    if n == 0
        return si, co
    elseif n == 1
        return co, -si
    elseif n == 2
        return -si, -co
    else
        return -co, si
    end
end

#@ base/special/trig.jl:202-202
_sincos(x::AbstractFloat) = sincos(x)

#@ base/special/trig.jl:203-203
_sincos(x) = (sin(x), cos(x))

#@ base/special/trig.jl:205-205
sincos(x) = _sincos(float(x))

#@ base/special/trig.jl:211-211
@inline sincos_kernel(y::Union{Float32, Float64, DoubleFloat32, DoubleFloat64}) = (sin_kernel(y), cos_kernel(y))

#@ base/special/trig.jl:214-232
function tan(x::T) where T<:Union{Float32, Float64}
    absx = abs(x)
    if absx < T(pi)/4
        if absx < sqrt(eps(T))/2 # first order dominates, but also allows tan(-0)=-0
            return x
        end
        return tan_kernel(x)
    elseif isnan(x)
        return x
    elseif isinf(x)
        return throw_finite_domainerror(:tan, x)
    end
    n, y = rem_pio2_kernel(x)
    if iseven(n)
        return tan_kernel(y,1)
    else
        return tan_kernel(y,-1)
    end
end

#@ base/special/trig.jl:234-234
@inline tan_kernel(y::Float64) = tan_kernel(DoubleFloat64(y, 0.0), 1)

#@ base/special/trig.jl:336-336
@inline tan_kernel(y::Float32) = tan_kernel(DoubleFloat32(y), 1)

#@ base/special/trig.jl:354-354
sin_kernel(x::Real) = sin(x)

#@ base/special/trig.jl:355-355
cos_kernel(x::Real) = cos(x)

#@ base/special/trig.jl:356-356
tan_kernel(x::Real) = tan(x)

#@ base/special/trig.jl:357-357
sincos_kernel(x::Real) = sincos(x)

#@ base/special/trig.jl:361-361
ASIN_X_MIN_THRESHOLD(::Type{Float32}) = 2.0f0^-12

#@ base/special/trig.jl:362-362
ASIN_X_MIN_THRESHOLD(::Type{Float64}) = sqrt(eps(Float64))

#@ base/special/trig.jl:389-389
@inline arc_tRt(t) = arc_p(t)/arc_q(t)

#@ base/special/trig.jl:392-418
@inline function asin_kernel(t::Float64, x::Float64)
    # we use that for 1/2 <= x < 1 we have
    #     asin(x) = pi/2-2*asin(sqrt((1-x)/2))
    # Let y = (1-x), z = y/2, s := sqrt(z), and pio2_hi+pio2_lo=pi/2;
    # then for x>0.98
    #     asin(x) = pi/2 - 2*(s+s*z*R(z))
    #         = pio2_hi - (2*(s+s*z*R(z)) - pio2_lo)
    # For x<=0.98, let pio4_hi = pio2_hi/2, then
    #     f = hi part of s;
    #     c = sqrt(z) - f = (z-f*f)/(s+f)     ...f+c=sqrt(z)
    #  and
    #     asin(x) = pi/2 - 2*(s+s*z*R(z))
    #         = pio4_hi+(pio4-2s)-(2s*z*R(z)-pio2_lo)
    #         = pio4_hi+(pio4-2f)-(2s*z*R(z)-(pio2_lo+2c))
    pio2_lo = 6.12323399573676603587e-17
    s = sqrt_llvm(t)
    tRt = arc_tRt(t)
    if abs(x) >= 0.975 # |x| > 0.975
        return flipsign(pi/2 - (2.0*(s + s*tRt) - pio2_lo), x)
    else
        s0 = reinterpret(Float64, (reinterpret(UInt64, s) >> 32) << 32)
        c = (t - s0*s0)/(s + s0)
        p = 2.0*s*tRt - (pio2_lo - 2.0*c)
        q = pi/4 - 2.0*s0
        return flipsign(pi/4 - (p-q), x)
    end
end

#@ base/special/trig.jl:419-423
@inline function asin_kernel(t::Float32, x::Float32)
    s = sqrt_llvm(Float64(t))
    tRt = arc_tRt(t) # rational approximation
    flipsign(Float32(pi/2 - 2*(s + s*tRt)), x)
end

#@ base/special/trig.jl:425-425
@noinline asin_domain_error(x) = throw(DomainError(x, "asin(x) is not defined for |x| > 1."))

#@ base/special/trig.jl:426-450
function asin(x::T) where T<:Union{Float32, Float64}
    # Since  asin(x) = x + x^3/6 + x^5*3/40 + x^7*15/336 + ...
    # we approximate asin(x) on [0,0.5] by
    #     asin(x) = x + x*x^2*R(x^2)
    # where
    #     R(x^2) is a rational approximation of (asin(x)-x)/x^3
    # and its remez error is bounded by
    #     |(asin(x)-x)/x^3 - R(x^2)| < 2^(-58.75)
    absx = abs(x)
    if absx >= T(1.0) # |x|>= 1
        if absx == T(1.0)
            return flipsign(T(pi)/2, x)
        end
        asin_domain_error(x)
    elseif absx < T(1.0)/2
        # if |x| sufficiently small, |x| is a good approximation
        if absx < ASIN_X_MIN_THRESHOLD(T)
            return x
        end
        return muladd(x, arc_tRt(x*x), x)
    end
    # else 1/2 <= |x| < 1
    t = (T(1.0) - absx)/2
    return asin_kernel(t, x)
end

#@ base/special/trig.jl:453-453
ATAN_1_O_2_HI(::Type{Float64}) = 4.63647609000806093515e-01 # atan(0.5).hi

#@ base/special/trig.jl:454-454
ATAN_2_O_2_HI(::Type{Float64}) = 7.85398163397448278999e-01 # atan(1.0).hi

#@ base/special/trig.jl:455-455
ATAN_3_O_2_HI(::Type{Float64}) = 9.82793723247329054082e-01 # atan(1.5).hi

#@ base/special/trig.jl:456-456
ATAN_INF_HI(::Type{Float64}) = 1.57079632679489655800e+00 # atan(Inf).hi

#@ base/special/trig.jl:458-458
ATAN_1_O_2_HI(::Type{Float32}) = 4.6364760399f-01 # atan(0.5).hi

#@ base/special/trig.jl:459-459
ATAN_2_O_2_HI(::Type{Float32}) = 7.8539812565f-01 # atan(1.0).hi

#@ base/special/trig.jl:460-460
ATAN_3_O_2_HI(::Type{Float32}) = 9.8279368877f-01 # atan(1.5).hi

#@ base/special/trig.jl:461-461
ATAN_INF_HI(::Type{Float32}) = 1.5707962513f+00 # atan(Inf).hi

#@ base/special/trig.jl:463-463
ATAN_1_O_2_LO(::Type{Float64}) = 2.26987774529616870924e-17 # atan(0.5).lo

#@ base/special/trig.jl:464-464
ATAN_2_O_2_LO(::Type{Float64}) = 3.06161699786838301793e-17 # atan(1.0).lo

#@ base/special/trig.jl:465-465
ATAN_3_O_2_LO(::Type{Float64}) = 1.39033110312309984516e-17 # atan(1.5).lo

#@ base/special/trig.jl:466-466
ATAN_INF_LO(::Type{Float64}) = 6.12323399573676603587e-17 # atan(Inf).lo

#@ base/special/trig.jl:468-468
ATAN_1_O_2_LO(::Type{Float32}) = 5.0121582440f-09  # atan(0.5).lo

#@ base/special/trig.jl:469-469
ATAN_2_O_2_LO(::Type{Float32}) = 3.7748947079f-08  # atan(1.0).lo

#@ base/special/trig.jl:470-470
ATAN_3_O_2_LO(::Type{Float32}) = 3.4473217170f-08  # atan(1.5).lo

#@ base/special/trig.jl:471-471
ATAN_INF_LO(::Type{Float32}) = 7.5497894159f-08  # atan(Inf).lo

#@ base/special/trig.jl:473-473
ATAN_LARGE_X(::Type{Float64}) = 2.0^66 # seems too large? 2.0^60 gives the same

#@ base/special/trig.jl:474-474
ATAN_SMALL_X(::Type{Float64}) = 2.0^-27

#@ base/special/trig.jl:475-475
ATAN_LARGE_X(::Type{Float32}) = 2.0f0^26

#@ base/special/trig.jl:476-476
ATAN_SMALL_X(::Type{Float32}) = 2.0f0^-12

#@ base/special/trig.jl:493-498
@inline function atan_pq(x)
    x² = x*x
    x⁴ = x²*x²
    # break sum from i=0 to 10 aT[i]z**(i+1) into odd and even poly
    atan_p(x², x⁴), atan_q(x⁴)
end

#@ base/special/trig.jl:500-554
function atan(x::T) where T<:Union{Float32, Float64}
    # Method
    #   1. Reduce x to positive by atan(x) = -atan(-x).
    #   2. According to the integer k=4t+0.25 chopped, t=x, the argument
    #      is further reduced to one of the following intervals and the
    #      arctangent of t is evaluated by the corresponding formula:
    #
    #      [0,7/16]      atan(x) = t-t^3*(a1+t^2*(a2+...(a10+t^2*a11)...)
    #      [7/16,11/16]  atan(x) = atan(1/2) + atan( (t-0.5)/(1+t/2) )
    #      [11/16.19/16] atan(x) = atan( 1 ) + atan( (t-1)/(1+t) )
    #      [19/16,39/16] atan(x) = atan(3/2) + atan( (t-1.5)/(1+1.5t) )
    #      [39/16,INF]   atan(x) = atan(INF) + atan( -1/t )
    #
    #  If isnan(x) is true, then the nan value will eventually be passed to
    #  atan_pq(x) and return the appropriate nan value.

    absx = abs(x)
    if absx >= ATAN_LARGE_X(T)
        return copysign(T(1.5707963267948966), x)
    end
    if absx < T(7/16)
        # no reduction needed
        if absx < ATAN_SMALL_X(T)
            return x
        end
        p, q = atan_pq(x)
        return x - x*(p + q)
    end
    xsign = sign(x)
    if absx < T(19/16) # 7/16 <= |x| < 19/16
        if absx < T(11/16) # 7/16 <= |x| <11/16
            hi = ATAN_1_O_2_HI(T)
            lo = ATAN_1_O_2_LO(T)
            x = (T(2.0)*absx - T(1.0))/(T(2.0) + absx)
        else # 11/16 <= |x| < 19/16
            hi = ATAN_2_O_2_HI(T)
            lo = ATAN_2_O_2_LO(T)
            x  = (absx - T(1.0))/(absx + T(1.0))
        end
    else
        if absx < T(39/16)  # 19/16 <= |x| < 39/16
            hi = ATAN_3_O_2_HI(T)
            lo = ATAN_3_O_2_LO(T)
            x = (absx - T(1.5))/(T(1.0) + T(1.5)*absx)
        else # 39/16 <= |x| < upper threshold (2.0^66 or 2.0f0^26)
            hi = ATAN_INF_HI(T)
            lo = ATAN_INF_LO(T)
            x  = -T(1.0)/absx
        end
    end
    # end of argument reduction
    p, q = atan_pq(x)
    z = hi - ((x*(p + q) - lo) - x)
    copysign(z, xsign)
end

#@ base/special/trig.jl:556-556
ATAN2_PI_LO(::Type{Float32}) = -8.7422776573f-08

#@ base/special/trig.jl:557-557
ATAN2_RATIO_BIT_SHIFT(::Type{Float32}) = 23

#@ base/special/trig.jl:558-558
ATAN2_RATIO_THRESHOLD(::Type{Float32}) = 26

#@ base/special/trig.jl:560-560
ATAN2_PI_LO(::Type{Float64}) = 1.2246467991473531772E-16

#@ base/special/trig.jl:561-561
ATAN2_RATIO_BIT_SHIFT(::Type{Float64}) = 20

#@ base/special/trig.jl:562-562
ATAN2_RATIO_THRESHOLD(::Type{Float64}) = 60
