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

#@ base/intfuncs.jl:371-371
invmod(n, ::Type{Union{}}, slurp...) = throw(MethodError(invmod, (n, Union{}, slurp...)))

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

#@ base/intfuncs.jl:478-478
@inline literal_pow(::typeof(^), x::AbstractFloat, ::Val{p}) where {p} = x^p

#@ base/intfuncs.jl:483-493
@inline function literal_pow(f::typeof(^), x, ::Val{p}) where {p}
    if p < 0
        if x isa BitInteger64
            f(Float64(x), p) # inv would cause rounding, while Float64^Integer is able to compensate the inverse
        else
            f(inv(x), -p)
        end
    else
        f(x, p)
    end
end

#@ base/intfuncs.jl:524-579
function powermod(x::Integer, p::Integer, m::T) where T<:Integer
    p == 0 && return mod(one(m),m)
    # When the concrete type of p is signed and has the lowest value,
    # `p < 0 && p == -p` is equivalent to `p == typemin(typeof(p))` for 2's complement representation.
    # but will work for integer types like `BigInt` that don't have `typemin` defined
    # It needs special handling otherwise will cause overflow problem.
    if p < 0
        if p == -p
            imod = invmod(x, m)
            rhalf = powermod(imod, -(p÷2), m)
            r::T = mod(widemul(rhalf, rhalf), m)
            isodd(p) && (r = mod(widemul(r, imod), m))
            #else odd
            return r
        else
            return powermod(invmod(x, m), -p, m)
        end
    end
    (m == 1 || m == -1) && return zero(m)

    mm = uabs(m)
    rr = one(mm)
    bb = oftype(mm, mod(x, mm))

    # legal && profitable
    if _powermod_mi_legal(mm) && (p > 2sizeof(mm))
        if bb == 0
            rr = zero(mm)
        else
            mis = MultiplicativeInverses.multiplicativeinverse(mm)
            Base.@assume_effects :terminates_locally while true
                if (p & 1) != 0
                    rr = mod(rr * bb, mis)
                end
                p >>= 1
                p == 0 && break
                bb = mod(bb * bb, mis)
            end
        end
    else
        if bb == 0
            rr = zero(mm)
        else
            Base.@assume_effects :terminates_locally while true
                if (p & 1) != 0
                    rr = oftype(mm, mod(widemul(rr, bb), mm))
                end
                p >>= 1
                p == 0 && break
                bb = oftype(mm, mod(widemul(bb, bb), mm))
            end
        end
    end
    r = oftype(m, rr)
    return (iszero(r) || (m > 0)) ? r : r + m
end

#@ base/intfuncs.jl:581-581
_powermod_mi_legal(::Integer) = false
