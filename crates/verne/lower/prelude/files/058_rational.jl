# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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

#@ base/rational.jl:531-580 made 533
function cmp(x::AbstractFloat, y::Rational)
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

#@ base/rational.jl:583-583
==(z::Complex , x::Rational) = isreal(z) & (real(z) == x)

#@ base/rational.jl:584-584
==(x::Rational, z::Complex ) = isreal(z) & (real(z) == x)

#@ base/rational.jl:586-589
function div(x::Rational, y::Integer, r::RoundingMode)
    xn,yn = divgcd(x.num,y)
    div(xn, checked_mul(x.den,yn), r)
end

#@ base/rational.jl:590-593
function div(x::Integer, y::Rational, r::RoundingMode)
    xn,yn = divgcd(x,y.num)
    div(checked_mul(xn,y.den), yn, r)
end

#@ base/rational.jl:594-598
function div(x::Rational, y::Rational, r::RoundingMode)
    xn,yn = divgcd(x.num,y.num)
    xd,yd = divgcd(x.den,y.den)
    div(checked_mul(xn,yd), checked_mul(xd,yn), r)
end

#@ base/rational.jl:602-603
div(x::T, y::T, r::RoundingMode) where {T<:Rational} =
    invoke(div, Tuple{Rational, Rational, RoundingMode}, x, y, r)

#@ base/rational.jl:604-610 made 606
div(x::Rational, y::Integer) = div(x, y, RoundToZero)

#@ base/rational.jl:604-610 made 607
fld(x::Rational, y::Integer) = div(x, y, RoundDown)

#@ base/rational.jl:604-610 made 608
cld(x::Rational, y::Integer) = div(x, y, RoundUp)

#@ base/rational.jl:604-610 made 606
div(x::Integer, y::Rational) = div(x, y, RoundToZero)

#@ base/rational.jl:604-610 made 607
fld(x::Integer, y::Rational) = div(x, y, RoundDown)

#@ base/rational.jl:604-610 made 608
cld(x::Integer, y::Rational) = div(x, y, RoundUp)

#@ base/rational.jl:604-610 made 606
div(x::Rational, y::Rational) = div(x, y, RoundToZero)

#@ base/rational.jl:604-610 made 607
fld(x::Rational, y::Rational) = div(x, y, RoundDown)

#@ base/rational.jl:604-610 made 608
cld(x::Rational, y::Rational) = div(x, y, RoundUp)

#@ base/rational.jl:612-612
round(x::Rational, r::RoundingMode=RoundNearest) = round(typeof(x), x, r)

#@ base/rational.jl:614-619
function round(::Type{T}, x::Rational{Tr}, r::RoundingMode=RoundNearest) where {T,Tr}
    if iszero(denominator(x)) && !(T <: Integer)
        return convert(T, copysign(unsafe_rational(one(Tr), zero(Tr)), numerator(x)))
    end
    _round_convert(T, div(numerator(x), denominator(x), r), x, r)
end

#@ base/rational.jl:621-626
function round(::Type{T}, x::Rational{Bool}, ::RoundingMode=RoundNearest) where T
    if denominator(x) == false && (T <: Integer)
        throw(DivideError())
    end
    convert(T, x)
end

#@ base/rational.jl:628-630
function ^(x::Rational, n::Integer)
    n >= 0 ? power_by_squaring(x,n) : power_by_squaring(inv(x),-n)
end

#@ base/rational.jl:632-632
^(x::Number, y::Rational) = x^(y.num/y.den)

#@ base/rational.jl:633-633
^(x::T, y::Rational) where {T<:AbstractFloat} = x^convert(T,y)

#@ base/rational.jl:634-634
^(z::Complex{T}, p::Rational) where {T<:Real} = z^convert(typeof(one(T)^p), p)

#@ base/rational.jl:641-641
iszero(x::Rational) = iszero(numerator(x))

#@ base/rational.jl:642-642
isone(x::Rational) = isone(numerator(x)) & isone(denominator(x))

#@ base/rational.jl:644-646
function lerpi(j::Integer, d::Integer, a::Rational, b::Rational)
    ((d-j)*a)/d + (j*b)/d
end

#@ base/rational.jl:648-648
float(::Type{Rational{T}}) where {T<:Integer} = float(T)

#@ base/rational.jl:650-655
function gcd(x::Rational, y::Rational)
    if isinf(x) != isinf(y)
        throw(ArgumentError("gcd is not defined between infinite and finite numbers"))
    end
    unsafe_rational(gcd(x.num, y.num), lcm(x.den, y.den))
end

#@ base/rational.jl:656-661
function lcm(x::Rational, y::Rational)
    if isinf(x) != isinf(y)
        throw(ArgumentError("lcm is not defined between infinite and finite numbers"))
    end
    return unsafe_rational(lcm(x.num, y.num), gcd(x.den, y.den))
end

#@ base/rational.jl:662-674
function gcdx(x::Rational, y::Rational)
    c = gcd(x, y)
    if iszero(c.num)
        a, b = zero(c.num), c.num
    elseif iszero(c.den)
        a = ifelse(iszero(x.den), one(c.den), c.den)
        b = ifelse(iszero(y.den), one(c.den), c.den)
    else
        idiv(x, c) = div(x.num, c.num) * div(c.den, x.den)
        _, a, b = gcdx(idiv(x, c), idiv(y, c))
    end
    c, a, b
end

#@ base/rational.jl:678-678
decompose(x::Rational) = numerator(x), 0, denominator(x)

#@ base/rational.jl:679-702
function hash(x::Rational{<:BitInteger64}, h::UInt)
    num, den = Base.numerator(x), Base.denominator(x)
    den == 1 && return hash(num, h)
    den == 0 && return hash(ifelse(num > 0, Inf, -Inf), h)
    if isodd(den) # since den != 1, this rational can't be a Float64
        pow = trailing_zeros(num)
        num >>= pow
        h = hash_integer(den, h)
    else
        pow = trailing_zeros(den)
        den >>= pow
        pow = -pow
        if den == 1
            if uabs(num) < UInt64(maxintfloat(Float64))
                return hash(ldexp(Float64(num),pow),h)
            end
        else
            h = hash_integer(den, h)
        end
    end
    h = hash_integer(pow, h)
    h = hash_integer((pow > 0) ? (num << (pow % 8)) : num, h)
    return h
end

#@ base/rational.jl:707-712
function length(r::AbstractUnitRange{T}) where T<:Rational
    @inline
    f = first(r)
    l = last(r)
    return div(l.num - f.num + f.den, f.den)
end

#@ base/rational.jl:713-720
function checked_length(r::AbstractUnitRange{T}) where T<:Rational
    f = first(r)
    l = last(r)
    if isempty(r)
        return f.num - f.num
    end
    return div(checked_add(checked_sub(l.num, f.num), f.den), f.den)
end
