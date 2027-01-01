# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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

#@ base/rational.jl:531-580 made 533
function <=(x::Rational, y::AbstractFloat)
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
        return xs <= ys
    elseif xs == 0
        return xn <= yn
    end
    (xb, yb) = (ndigits0z(xc, 2) + xp, ndigits0z(yc, 2) + yp)
    if xb == yb
        (xc, yc) = promote(xc, yc)
        if xp > yp
            xc = xc << (xp - yp)
        else
            yc = yc << (yp - xp)
        end
        return xc <= yc
    else
        return if xc > 0
                xb <= yb
            else
                yb <= xb
            end
    end
end

#@ base/rational.jl:531-580 made 533
function <=(x::AbstractFloat, y::Rational)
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
        return xs <= ys
    elseif xs == 0
        return xn <= yn
    end
    (xb, yb) = (ndigits0z(xc, 2) + xp, ndigits0z(yc, 2) + yp)
    if xb == yb
        (xc, yc) = promote(xc, yc)
        if xp > yp
            xc = xc << (xp - yp)
        else
            yc = yc << (yp - xp)
        end
        return xc <= yc
    else
        return if xc > 0
                xb <= yb
            else
                yb <= xb
            end
    end
end

#@ base/rational.jl:531-580 made 533
function cmp(x::Rational, y::AbstractFloat)
    if isnan(x)
        return if isnan(y)
                0
            else
                1
            end
    end
    if isnan(y)
        return -1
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
        return cmp(xs, ys)
    elseif xs == 0
        return cmp(xn, yn)
    end
    (xb, yb) = (ndigits0z(xc, 2) + xp, ndigits0z(yc, 2) + yp)
    if xb == yb
        (xc, yc) = promote(xc, yc)
        if xp > yp
            xc = xc << (xp - yp)
        else
            yc = yc << (yp - xp)
        end
        return cmp(xc, yc)
    else
        return if xc > 0
                cmp(xb, yb)
            else
                cmp(yb, xb)
            end
    end
end
