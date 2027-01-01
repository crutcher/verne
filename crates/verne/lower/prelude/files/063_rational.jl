# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/rational.jl:9-15
struct Rational{T<:Integer} <: Real
    num::T
    den::T

    # Unexported inner constructor of Rational that bypasses all checks
    global unsafe_rational(::Type{T}, num, den) where {T} = new{T}(num, den)
end

#@ base/rational.jl:17-17
unsafe_rational(num::T, den::T) where {T<:Integer} = unsafe_rational(T, num, den)

#@ base/rational.jl:18-18
unsafe_rational(num::Integer, den::Integer) = unsafe_rational(promote(num, den)...)

#@ base/rational.jl:20-26
function checked_den(::Type{T}, num::T, den::T) where T<:Integer
    if signbit(den)
        den = checked_neg(den)
        num = checked_neg(num)
    end
    return unsafe_rational(T, num, den)
end

#@ base/rational.jl:27-27
checked_den(num::T, den::T) where T<:Integer = checked_den(T, num, den)

#@ base/rational.jl:28-28
checked_den(num::Integer, den::Integer) = checked_den(promote(num, den)...)

#@ base/rational.jl:30-30
@noinline __throw_rational_argerror_zero(T) = throw(ArgumentError(LazyString("invalid rational: zero(", T, ")//zero(", T, ")")))

#@ base/rational.jl:31-46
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

#@ base/rational.jl:48-48
Rational(n::T, d::T) where {T<:Integer} = Rational{T}(n, d)

#@ base/rational.jl:49-49
Rational(n::Integer, d::Integer) = Rational(promote(n, d)...)

#@ base/rational.jl:50-50
Rational(n::Integer) = unsafe_rational(n, one(n))

#@ base/rational.jl:59-62
function divgcd(x::TX, y::TY)::Tuple{TX, TY} where {TX<:Integer, TY<:Integer}
    g = gcd(uabs(x), uabs(y))
    div(x,g), div(y,g)
end

#@ base/rational.jl:91-91
//(n::Integer,  d::Integer) = Rational(n,d)

#@ base/rational.jl:93-101
function //(x::Rational, y::Integer)
    xn, yn = divgcd(promote(x.num, y)...)
    # If x is infinite, the denominator below is zero and cannot carry the
    # sign of y, so apply that sign to the numerator instead.
    if iszero(x.den) && signbit(yn)
        xn = checked_neg(xn)
    end
    checked_den(xn, checked_mul(x.den, yn))
end

#@ base/rational.jl:102-105
function //(x::Integer,  y::Rational)
    xn, yn = divgcd(promote(x, y.num)...)
    checked_den(checked_mul(xn, y.den), yn)
end

#@ base/rational.jl:106-114
function //(x::Rational, y::Rational)
    xn,yn = divgcd(promote(x.num, y.num)...)
    xd,yd = divgcd(promote(x.den, y.den)...)
    # See the comment in `//(::Rational, ::Integer)`.
    if iszero(xd) && signbit(yn)
        xn = checked_neg(xn)
    end
    checked_den(checked_mul(xn, yd), checked_mul(xd, yn))
end

#@ base/rational.jl:116-116
//(x::Complex, y::Real) = complex(real(x)//y, imag(x)//y)

#@ base/rational.jl:120-128
function _complex_exact_inv(y::Complex)
    c, d = reim(y)
    num = if (isinf(c) | isinf(d))
        conj(zero(y))
    else
        conj(y)
    end
    num, abs2(y)
end

#@ base/rational.jl:137-140
function //(x::Number, y::Complex)
    num, den = _complex_exact_inv(y)
    (x * num) // den
end

#@ base/rational.jl:154-154
//(X::AbstractArray, y::Number) = X .// y

#@ base/rational.jl:175-187
function parse(::Type{Rational{T}}, s::AbstractString) where T<:Integer
    ss = split(s, '/'; limit = 2)
    if isone(length(ss))
        return Rational{T}(parse(T, s))
    end
    @inbounds ns, ds = ss[1], ss[2]
    if startswith(ds, '/')
        ds = chop(ds; head = 1, tail = 0)
    end
    n = parse(T, ns)
    d = parse(T, ds)
    return n//d
end

#@ base/rational.jl:190-192
function Rational{T}(x::Rational) where T<:Integer
    unsafe_rational(T, convert(T, x.num), convert(T, x.den))
end

#@ base/rational.jl:193-195
function Rational{T}(x::Integer) where T<:Integer
    unsafe_rational(T, T(x), T(one(x)))
end

#@ base/rational.jl:197-197
Rational(x::Rational) = x

#@ base/rational.jl:218-222
function Rational{T}(x::AbstractFloat) where T<:Integer
    r = rationalize(T, x, tol=0)
    x == convert(typeof(x), r) || throw(InexactError(:Rational, Rational{T}, x))
    r
end

#@ base/rational.jl:223-223
Rational(x::Float64) = Rational{Int64}(x)

#@ base/rational.jl:224-224
Rational(x::Float32) = Rational{Int}(x)

#@ base/rational.jl:226-226
big(q::Rational) = unsafe_rational(big(numerator(q)), big(denominator(q)))

#@ base/rational.jl:230-230
promote_rule(::Type{Rational{T}}, ::Type{S}) where {T<:Integer,S<:Integer} = Rational{promote_type(T,S)}

#@ base/rational.jl:231-231
promote_rule(::Type{Rational{T}}, ::Type{Rational{S}}) where {T<:Integer,S<:Integer} = Rational{promote_type(T,S)}

#@ base/rational.jl:232-232
promote_rule(::Type{Rational{T}}, ::Type{S}) where {T<:Integer,S<:AbstractFloat} = promote_type(T,S)

#@ base/rational.jl:234-234
widen(::Type{Rational{T}}) where {T} = Rational{widen(T)}

#@ base/rational.jl:236-236
@noinline __throw_negate_unsigned() = throw(OverflowError("cannot negate unsigned number"))

#@ base/rational.jl:256-319
function rationalize(::Type{T}, x::AbstractFloat, tol::Real) where T<:Integer
    tol < 0 && throw(ArgumentError("Tolerance can not be negative. tol=$tol"))
    T<:Unsigned && x < 0 && __throw_negate_unsigned()
    isnan(x) && return T(x)//one(T)
    isinf(x) && return unsafe_rational(x < 0 ? -one(T) : one(T), zero(T))

    p,  q  = (x < 0 ? -one(T) : one(T)), zero(T)
    pp, qq = zero(T), one(T)

    x = abs(x)
    a = trunc(x)
    r = x-a
    y = one(x)
    tolx = oftype(x, tol)
    nt, t, tt = tolx, zero(tolx), tolx

    # compute the successive convergents of the continued fraction
    #  np // nq = (p*a + pp) // (q*a + qq)
    while r > nt
        try
            ia = convert(T,a)
            np = checked_add(checked_mul(ia,p),pp)
            nq = checked_add(checked_mul(ia,q),qq)
            p, pp = np, p
            q, qq = nq, q
        catch e
            isa(e,InexactError) || isa(e,OverflowError) || rethrow()
            (a ≤ 2 || ((-p == p) && (p < 0))) && return p // q
            # find best semiconvergent that fits in T
            ia_p = iszero(p) ? typemax(T) : fld(typemax(T) - abs(pp), abs(p))
            ia_q = iszero(q) ? typemax(T) : fld(typemax(T) - qq, q)
            ia = min(ia_p, ia_q)
            return ia > a/2 ? (ia*p + pp) // (ia*q + qq) : p // q
        end

        # naive approach of using
        #   x = 1/r; a = trunc(x); r = x - a
        # is inexact, so we store x as x/y
        x, y = y, r
        a, r = divrem(x,y)

        # maintain
        # x0 = (p + (-1)^i * r) / q
        t, tt = nt, t
        nt = a*t+tt
    end

    # find optimal semiconvergent
    # smallest a such that x-a*y < a*t+tt
    a_min = cld(x-tt,y+t)
    try
        ia = convert(T,a_min)
        np = checked_add(checked_mul(ia,p),pp)
        nq = checked_add(checked_mul(ia,q),qq)
        return np // nq
    catch e
        isa(e,InexactError) || isa(e,OverflowError) || rethrow()
        (a ≤ 2 || ((-p == p) && (p < 0))) && return p // q
        ia_p = iszero(p) ? typemax(T) : fld(typemax(T) - abs(pp), abs(p))
        ia_q = iszero(q) ? typemax(T) : fld(typemax(T) - qq, q)
        ia = min(ia_p, ia_q)
        return ia > a/2 ? (ia*p + pp) // (ia*q + qq) : p // q
    end
end

#@ base/rational.jl:321-321
rationalize(x::Real; kvs...) = rationalize(Int, x; kvs...)

#@ base/rational.jl:323-323
rationalize(x::Complex; kvs...) = Complex(rationalize(Int, x.re; kvs...), rationalize(Int, x.im; kvs...))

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
