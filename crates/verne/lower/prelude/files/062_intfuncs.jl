# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/intfuncs.jl:44-51
function gcd(a::T, b::T) where T<:Integer
    while b != 0
        t = b
        b = rem(a, b)
        a = t
    end
    checked_abs(a)
end

#@ base/intfuncs.jl:53-64
function gcd(a::T, b::T) where T<:BitInteger
    a == 0 && return Base.checked_abs(b)
    b == 0 && return Base.checked_abs(a)
    if a isa Signed && a == typemin(T)
        if a == b
            Base.__throw_gcd_overflow(a, b)
        else
            a, b = b, a
        end
    end
    return _gcd(a, b)
end

#@ base/intfuncs.jl:65-66
@noinline __throw_gcd_overflow(a, b) =
    throw(OverflowError(LazyString("gcd(", a, ", ", b, ") overflows")))

#@ base/intfuncs.jl:68-71
function absdiff(x::T,y::T) where {T<:Unsigned}
    d = max(x,y) - min(x,y)
    d, d
end

#@ base/intfuncs.jl:72-75
function absdiff(x::T,y::T) where {T<:Signed}
    d = x - y
    abs(d), d
end

#@ base/intfuncs.jl:80-95
@assume_effects :terminates_locally function _gcd(ain::T, bin::T) where T<:BitInteger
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

#@ base/intfuncs.jl:136-144
function lcm(a::T, b::T) where T<:Integer
    # explicit a==0 test is to handle case of lcm(0, 0) correctly
    # explicit b==0 test is to handle case of lcm(typemin(T),0) correctly
    if a == 0 || b == 0
        return zero(a)
    else
        return checked_abs(checked_mul(a, div(b, gcd(b,a))))
    end
end

#@ base/intfuncs.jl:146-150
function _promote_mixed_signs(a::Signed, b::Unsigned)
    # handle the case a == typemin(typeof(a)) if R != typeof(a)
    R = promote_typeof(a, b)
    promote(abs(a % signed(R)), b)
end

#@ base/intfuncs.jl:152-152
gcd(a::Integer) = checked_abs(a)

#@ base/intfuncs.jl:153-153
gcd(a::Rational) = checked_abs(a.num) // a.den

#@ base/intfuncs.jl:155-155
gcd(a::Unsigned, b::Signed) = gcd(b, a)

#@ base/intfuncs.jl:156-156
gcd(a::Signed, b::Unsigned) = gcd(_promote_mixed_signs(a, b)...)

#@ base/intfuncs.jl:157-157
lcm(a::Unsigned, b::Signed) = lcm(promote(a, abs(b))...)

#@ base/intfuncs.jl:158-158
lcm(a::Signed, b::Unsigned) = lcm(_promote_mixed_signs(a, b)...)

#@ base/intfuncs.jl:159-159
gcd(a::Real, b::Real) = gcd(promote(a,b)...)

#@ base/intfuncs.jl:160-160
lcm(a::Real, b::Real) = lcm(promote(a,b)...)

#@ base/intfuncs.jl:161-161
gcd(a::Real, b::Real, c::Real...) = gcd(a, gcd(b, c...))

#@ base/intfuncs.jl:162-162
lcm(a::Real, b::Real, c::Real...) = lcm(a, lcm(b, c...))

#@ base/intfuncs.jl:163-163
gcd(a::T, b::T) where T<:Real = throw(MethodError(gcd, (a,b)))

#@ base/intfuncs.jl:164-164
lcm(a::T, b::T) where T<:Real = throw(MethodError(lcm, (a,b)))

#@ base/intfuncs.jl:189-189
_gcdx_update(s0::T, q::T, s1::T) where {T<:Unsigned} = s0 -% q *% s1

#@ base/intfuncs.jl:190-190
_gcdx_update(s0, q, s1) = s0 - q*s1

#@ base/intfuncs.jl:235-260
Base.@assume_effects :terminates_locally function gcdx(a::T, b::T) where {T<:Integer}
    if iszero(a) && iszero(b)
        return (zero(T), zero(T), zero(T))
    elseif isone(abs(b))
        # handles (typemin(::Signed), -1)
        return (one(T), zero(T), b)
    elseif isone(abs(a))
        return (one(T), a, zero(T))
    end
    # a0, b0 = a, b
    s0, s1 = oneunit(T), zero(T)
    t0, t1 = s1, s0
    # The loop invariant is: s0*a0 + t0*b0 == a && s1*a0 + t1*b0 == b
    while !iszero(b)
        q, r = divrem(a, b)
        a, b = b, r
        s0, s1 = s1, _gcdx_update(s0, q, s1)
        t0, t1 = t1, _gcdx_update(t0, q, t1)
    end
    # for cases like abs(Int8(-128))
    if isnegative(a) && isnegative(abs(a))
        throw(DomainError((a, b), LazyString("gcd not representable in ", T)))
    else
        return isnegative(a) ? (abs(a), -s0, -t0) : (a, s0, t0)
    end
end

#@ base/intfuncs.jl:261-261
gcdx(a::Real, b::Real) = gcdx(promote(a,b)...)

#@ base/intfuncs.jl:262-262
gcdx(a::T, b::T) where T<:Real = throw(MethodError(gcdx, (a,b)))

#@ base/intfuncs.jl:263-263
gcdx(a::Real) = (gcd(a), signbit(a) ? -one(a) : one(a))

#@ base/intfuncs.jl:264-274
function gcdx(a::Real, b::Real, cs::Real...)
    # a solution to the 3-arg `gcdx(a,b,c)` problem, `u*a + v*b + w*c = gcd(a,b,c)`, can be
    # obtained from the 2-arg problem in three steps:
    #   1. `gcdx(a,b)`: solve `i*a + j*b = d′ = gcd(a,b)` for `(i,j)`
    #   2. `gcdx(d′,c)`: solve `x*gcd(a,b) + yc = gcd(gcd(a,b),c) = gcd(a,b,c)` for `(x,y)`
    #   3. return `d = gcd(a,b,c)`, `u = i*x`, `v = j*x`, and `w = y`
    # the N-arg solution proceeds similarly by recursion
    d, i, j = gcdx(a, b)
    d′, x, ys... = gcdx(d, cs...)
    return d′, i*x, j*x, ys...
end

#@ base/intfuncs.jl:276-281
function gcdx(a::Signed, b::Unsigned)
    R = promote_typeof(a, b)
    d, u, v = gcdx(promote(abs(a % signed(R)), b)...)
    flip_typemin = isnegative(a) & (R <: Signed)
    d, flipsign(u, a -% oftype(a, flip_typemin)), v
end

#@ base/intfuncs.jl:282-285
function gcdx(a::Unsigned, b::Signed)
    d, v, u = gcdx(b, a)
    d, u, v
end

#@ base/intfuncs.jl:308-335
function invmod(n::Integer, m::Integer)
    # The postcondition is: mod(widemul(result, n), m) == mod(one(T), m) && iszero(div(result, m))
    iszero(m) && throw(DomainError(m, "`m` must not be 0."))
    R = promote_typeof(n, m)
    if R <: Signed
        x = _bezout_coef(n, m)
        return mod(x, m)
    else
        S = signed(R)
        if !hastypemax(S) || (n <= typemax(S)) && (m <= typemax(S))
            x = _bezout_coef(n % S, m % S)

            # this branch is only hit if R <: Unsigned, so we don't have
            # to worry about abs(typemin(::Signed)) overflow. If `m` is
            # signed then `x` must be unsigned, and thus never negative
            isnegative(x) && (x += abs(m))
            return mod(x % R, m)
        else
            # since gcdx only promises bezout w.r.t overflow for unsigned ints,
            # we have to widen to a signed type
            W = widen(S)
            x = _bezout_coef(n % W, m % W)
            t = mod(x, m % W)
            isnegative(m) && (t -= m)
            return mod(t % R, m)
        end
    end
end

#@ base/intfuncs.jl:337-341
function _bezout_coef(n, m)
    g, x, _ = gcdx(n, m)
    g != 1 && throw(DomainError((n, m), LazyString("Greatest common divisor is ", g, ".")))
    return x
end

#@ base/intfuncs.jl:370-370
invmod(n::Integer, ::Type{T}) where {T<:BitInteger} = invmod(n % T)

#@ base/intfuncs.jl:371-371
invmod(n, ::Type{Union{}}, slurp...) = throw(MethodError(invmod, (n, Union{}, slurp...)))

#@ base/intfuncs.jl:373-382
function invmod(n::T) where {T<:BitInteger}
    isodd(n) || throw(DomainError(n, "Argument must be odd."))
    x = (3 *% n ⊻ 2) % T
    y = (one(T) -% n *% x) % T
    for _ = 1:trailing_zeros(2*sizeof(T))
        x = x *% (y +% one(T))
        y = y *% y
    end
    return x
end

#@ base/intfuncs.jl:385-387
@noinline throw_domerr_powbysq(::Any, p) = throw(DomainError(p, LazyString(
    "Cannot raise an integer x to a negative power ", p, ".",
    "\nConvert input to float.")))

#@ base/intfuncs.jl:388-392
@noinline throw_domerr_powbysq(::Integer, p) = throw(DomainError(p, LazyString(
    "Cannot raise an integer x to a negative power ", p, ".",
    "\nMake x or ", p, " a float by adding a zero decimal ",
    "(e.g., 2.0^", p, " or 2^", float(p), " instead of 2^", p, ") ",
    "or write 1/x^", -p, ", float(x)^", p, ", x^float(", p, ") or (x//1)^", p, ".")))

#@ base/intfuncs.jl:393-397
@noinline throw_domerr_powbysq(::AbstractMatrix, p) = throw(DomainError(p, LazyString(
    "Cannot raise an integer matrix x to a negative power ", p, ".",
    "\nMake x a float matrix by adding a zero decimal ",
    "(e.g., [2.0 1.0;1.0 0.0]^", p, " instead of [2 1;1 0]^", p, ") ",
    "or write float(x)^", p, " or Rational.(x)^", p, ".")))

#@ base/intfuncs.jl:399-443
@assume_effects :terminates_locally function power_by_squaring(x_, p::Integer; mul=*)
    x_squared_ = x_ * x_
    x_squared_type = typeof(x_squared_)
    T = if x_ isa Number
        promote_type(typeof(x_), x_squared_type)
    else
        x_squared_type
    end
    x = convert(T, x_)
    square_is_useful = mul === *
    if p == 1
        return copy(x)
    elseif p == 0
        return one(x)
    elseif p == 2
        if square_is_useful  # avoid performing the same multiplication a second time when possible
            return convert(T, x_squared_)
        end
        return mul(x, x)
    elseif p < 0
        isone(x) && return copy(x)
        isone(-x) && return iseven(p) ? one(x) : copy(x)
        throw_domerr_powbysq(x, p)
    end
    t = trailing_zeros(p) + 1
    p >>= t
    if square_is_useful  # avoid performing the same multiplication a second time when possible
        if (t -= 1) > 0
            x = convert(T, x_squared_)
        end
    end
    while (t -= 1) > 0
        x = mul(x, x)
    end
    y = x
    while p > 0
        t = trailing_zeros(p) + 1
        p >>= t
        while (t -= 1) >= 0
            x = mul(x, x)
        end
        y = mul(y, x)
    end
    return y
end

#@ base/intfuncs.jl:444-444
power_by_squaring(x::Bool, p::Unsigned) = ((p==0) | x)

#@ base/intfuncs.jl:445-448
function power_by_squaring(x::Bool, p::Integer)
    p < 0 && !x && throw_domerr_powbysq(x, p)
    return (p==0) | x
end

#@ base/intfuncs.jl:450-450
^(x::T, p::T) where {T<:Integer} = power_by_squaring(x,p)

#@ base/intfuncs.jl:451-451
^(x::Number, p::Integer)  = power_by_squaring(x,p)

#@ base/intfuncs.jl:460-460
@inline literal_pow(f, x, ::Val{p}) where {p} = f(x,p)

#@ base/intfuncs.jl:464-464
const HWReal = Union{Int8,Int16,Int32,Int64,UInt8,UInt16,UInt32,UInt64,Float16,Float32,Float64}
