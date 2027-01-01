# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/rational.jl:323-323
rationalize(x::Complex; kvs...) = Complex(rationalize(Int, x.re; kvs...), rationalize(Int, x.im; kvs...))

#@ base/rational.jl:324-324
rationalize(::Type{T}, x::Rational; tol::Real = eps(float(x))) where {T<:Integer} = rationalize(T, x, tol)

#@ base/rational.jl:325-325
rationalize(x::Rational{T}; kvs...) where {T<:Integer} = rationalize(T, x; kvs...)

#@ base/rational.jl:326-333
function rationalize(::Type{T}, x::Rational, tol::Real) where {T<:Integer}
    T<:Unsigned && x < 0 && __throw_negate_unsigned()
    if !hastypemax(T) || (typemin(T) ≤ x.num ≤ typemax(T) && x.den ≤ typemax(T))
        return Rational{T}(x)
    end
    isfinite(float(x)) && tol ≥ eps(float(x))/2 || throw(InexactError(:rationalize, Rational{T}, x))
    return rationalize(T, float(x), tol)
end

#@ base/rational.jl:334-334
rationalize(x::Integer; kvs...) = Rational(x)

#@ base/rational.jl:335-342
function rationalize(::Type{T}, x::Integer; kvs...) where {T<:Integer}
    T<:Unsigned && x < 0 && __throw_negate_unsigned()
    if Base.hastypemax(T) # BigInt doesn't
        x < typemin(T) && return unsafe_rational(-one(T), zero(T))
        x > typemax(T) && return unsafe_rational(one(T), zero(T))
    end
    return Rational{T}(x)
end

#@ base/rational.jl:343-343
rationalize(::Type{Union{}}, slurp...; kwargs...) = throw(MethodError(rationalize, (Union{}, slurp...)))

#@ base/rational.jl:361-361
numerator(x::Rational) = x.num

#@ base/rational.jl:384-384
denominator(x::Rational) = x.den

#@ base/rational.jl:387-387
sign(x::Rational) = oftype(x, sign(x.num))

#@ base/rational.jl:388-388
signbit(x::Rational) = signbit(x.num)

#@ base/rational.jl:390-390
abs(x::Rational) = unsafe_rational(checked_abs(x.num), x.den)

#@ base/rational.jl:392-392
typemin(::Type{Rational{T}}) where {T<:Signed} = unsafe_rational(T, -one(T), zero(T))

#@ base/rational.jl:393-393
typemin(::Type{Rational{T}}) where {T<:Integer} = unsafe_rational(T, zero(T), one(T))

#@ base/rational.jl:394-394
typemax(::Type{Rational{T}}) where {T<:Integer} = unsafe_rational(T, one(T), zero(T))

#@ base/rational.jl:396-396
isinteger(x::Rational) = x.den == 1

#@ base/rational.jl:397-397
ispow2(x::Rational) = ispow2(x.num) & ispow2(x.den)

#@ base/rational.jl:399-399
+(x::Rational) = unsafe_rational(+x.num, x.den)

#@ base/rational.jl:400-400
-(x::Rational) = unsafe_rational(-x.num, x.den)

#@ base/rational.jl:402-405
function -(x::Rational{T}) where T<:BitSigned
    x.num == typemin(T) && __throw_rational_numerator_typemin(T)
    unsafe_rational(-x.num, x.den)
end

#@ base/rational.jl:406-406
@noinline __throw_rational_numerator_typemin(T) = throw(OverflowError(LazyString("rational numerator is typemin(", T, ")")))

#@ base/rational.jl:408-411
function -(x::Rational{T}) where T<:Unsigned
    x.num != zero(T) && __throw_negate_unsigned()
    x
end

#@ base/rational.jl:413-413
-%(x::Rational) = unsafe_rational(-%(x.num), x.den)

#@ base/rational.jl:415-422
function +(x::Rational, y::Rational)
    xp, _ = promote(x, y)::NTuple{2,Rational}
    if isinf(x) && x == y
        return xp
    end
    xd, yd = divgcd(promote(x.den, y.den)...)
    Rational(checked_add(checked_mul(x.num, yd), checked_mul(y.num, xd)), checked_mul(x.den, yd))
end

#@ base/rational.jl:424-431
function +%(x::Rational, y::Rational)
    xp, yp = promote(x, y)::NTuple{2,Rational}
    if isinf(x) && x == y
        return xp
    end
    xd, yd = divgcd(promote(x.den, y.den)...)
    Rational(+%(*%(x.num,yd), *%(y.num,xd)), *%(x.den,yd))
end

#@ base/rational.jl:433-440
function -(x::Rational, y::Rational)
    xp, _ = promote(x, y)::NTuple{2,Rational}
    if isinf(x) && isinf(y) && x != y
        return xp
    end
    xd, yd = divgcd(promote(x.den, y.den)...)
    Rational(checked_sub(checked_mul(x.num, yd), checked_mul(y.num, xd)), checked_mul(x.den, yd))
end

#@ base/rational.jl:442-449
function -%(x::Rational, y::Rational)
    xp, yp = promote(x, y)::NTuple{2,Rational}
    if isinf(x) && isinf(y) && x != y
        return xp
    end
    xd, yd = divgcd(promote(x.den, y.den)...)
    Rational(-%(*%(x.num, yd), *%(y.num, xd)), *%(x.den, yd))
end

#@ base/rational.jl:451-458 made 453
function rem(x::Rational, y::Rational)
    (xd, yd) = divgcd(promote(x.den, y.den)...)
    Rational(rem(checked_mul(x.num, yd), checked_mul(y.num, xd)), checked_mul(x.den, yd))
end

#@ base/rational.jl:451-458 made 453
function mod(x::Rational, y::Rational)
    (xd, yd) = divgcd(promote(x.den, y.den)...)
    Rational(mod(checked_mul(x.num, yd), checked_mul(y.num, xd)), checked_mul(x.den, yd))
end

#@ base/rational.jl:460-466 made 462
function +(x::Rational, y::Integer)
    unsafe_rational(checked_add(x.num, checked_mul(x.den, y)), x.den)
end

#@ base/rational.jl:460-466 made 462
function -(x::Rational, y::Integer)
    unsafe_rational(checked_sub(x.num, checked_mul(x.den, y)), x.den)
end

#@ base/rational.jl:460-466 made 462
function rem(x::Rational, y::Integer)
    unsafe_rational(rem(x.num, checked_mul(x.den, y)), x.den)
end

#@ base/rational.jl:460-466 made 462
function mod(x::Rational, y::Integer)
    unsafe_rational(mod(x.num, checked_mul(x.den, y)), x.den)
end

#@ base/rational.jl:467-473 made 469
function +(y::Integer, x::Rational)
    unsafe_rational(checked_add(checked_mul(x.den, y), x.num), x.den)
end

#@ base/rational.jl:467-473 made 469
function -(y::Integer, x::Rational)
    unsafe_rational(checked_sub(checked_mul(x.den, y), x.num), x.den)
end

#@ base/rational.jl:474-480 made 476
function rem(y::Integer, x::Rational)
    Rational(rem(checked_mul(x.den, y), x.num), x.den)
end

#@ base/rational.jl:474-480 made 476
function mod(y::Integer, x::Rational)
    Rational(mod(checked_mul(x.den, y), x.num), x.den)
end

#@ base/rational.jl:482-486
function *(x::Rational, y::Rational)
    xn, yd = divgcd(promote(x.num, y.den)...)
    xd, yn = divgcd(promote(x.den, y.num)...)
    unsafe_rational(checked_mul(xn, yn), checked_mul(xd, yd))
end

#@ base/rational.jl:487-490
function *(x::Rational, y::Integer)
    xd, yn = divgcd(promote(x.den, y)...)
    unsafe_rational(checked_mul(x.num, yn), xd)
end

#@ base/rational.jl:491-494
function *(y::Integer, x::Rational)
    yn, xd = divgcd(promote(y, x.den)...)
    unsafe_rational(checked_mul(yn, x.num), xd)
end

#@ base/rational.jl:497-499
function *(x::Bool, y::T)::promote_type(Bool,T) where T<:Rational
    return ifelse(x, y, copysign(zero(y), y))
end

#@ base/rational.jl:500-500
*(y::Rational, x::Bool) = x * y

#@ base/rational.jl:502-502
/(x::Integer, y::Rational) = x//y

#@ base/rational.jl:503-503
inv(x::Rational{T}) where {T} = checked_den(x.den, x.num)

#@ base/rational.jl:505-505
fma(x::Rational, y::Rational, z::Rational) = x*y+z

#@ base/rational.jl:507-507
==(x::Rational, y::Rational) = (x.den == y.den) & (x.num == y.num)

#@ base/rational.jl:508-509
<( x::Rational, y::Rational) = x.den == y.den ? x.num < y.num :
                               widemul(x.num,y.den) < widemul(x.den,y.num)

#@ base/rational.jl:510-511
<=(x::Rational, y::Rational) = x.den == y.den ? x.num <= y.num :
                               widemul(x.num,y.den) <= widemul(x.den,y.num)

#@ base/rational.jl:514-514
==(x::Rational, y::Integer ) = (x.den == 1) & (x.num == y)

#@ base/rational.jl:515-515
==(x::Integer , y::Rational) = y == x

#@ base/rational.jl:516-516
<( x::Rational, y::Integer ) = x.num < widemul(x.den,y)

#@ base/rational.jl:517-517
<( x::Integer , y::Rational) = widemul(x,y.den) < y.num

#@ base/rational.jl:518-518
<=(x::Rational, y::Integer ) = x.num <= widemul(x.den,y)

#@ base/rational.jl:519-519
<=(x::Integer , y::Rational) = widemul(x,y.den) <= y.num

#@ base/rational.jl:521-527
function ==(x::AbstractFloat, q::Rational)
    if isfinite(x)
        (count_ones(q.den) == 1) && (ldexp(x, top_set_bit(q.den-1)) == q.num)
    else
        x == q.num/q.den
    end
end

#@ base/rational.jl:529-529
==(q::Rational, x::AbstractFloat) = x == q

#@ base/rational.jl:531-580 made 533
function <(x::Rational, y::AbstractFloat)
    if isnan(x)
        return false
    end
    if isnan(y)
        return false
    end
    (xn, xp, xd) = decompose(x)
    (yn, yp, yd) = decompose(y)
    if xd < 0
        xn = -xn
        xd = -xd
    end
    if yd < 0
        yn = -yn
        yd = -yd
    end
    (xc, yc) = (widemul(xn, yd), widemul(yn, xd))
    (xs, ys) = (sign(xc), sign(yc))
    if xs != ys
        return xs < ys
    elseif xs == 0
        return xn < yn
    end
    (xb, yb) = (ndigits0z(xc, 2) + xp, ndigits0z(yc, 2) + yp)
    if xb == yb
        (xc, yc) = promote(xc, yc)
        if xp > yp
            xc = xc << (xp - yp)
        else
            yc = yc << (yp - xp)
        end
        return xc < yc
    else
        return if xc > 0
                xb < yb
            else
                yb < xb
            end
    end
end

#@ base/rational.jl:531-580 made 533
function <(x::AbstractFloat, y::Rational)
    if isnan(x)
        return false
    end
    if isnan(y)
        return false
    end
    (xn, xp, xd) = decompose(x)
    (yn, yp, yd) = decompose(y)
    if xd < 0
        xn = -xn
        xd = -xd
    end
    if yd < 0
        yn = -yn
        yd = -yd
    end
    (xc, yc) = (widemul(xn, yd), widemul(yn, xd))
    (xs, ys) = (sign(xc), sign(yc))
    if xs != ys
        return xs < ys
    elseif xs == 0
        return xn < yn
    end
    (xb, yb) = (ndigits0z(xc, 2) + xp, ndigits0z(yc, 2) + yp)
    if xb == yb
        (xc, yc) = promote(xc, yc)
        if xp > yp
            xc = xc << (xp - yp)
        else
            yc = yc << (yp - xp)
        end
        return xc < yc
    else
        return if xc > 0
                xb < yb
            else
                yb < xb
            end
    end
end
