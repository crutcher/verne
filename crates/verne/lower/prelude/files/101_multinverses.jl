# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/multinverses.jl:8-8
unsigned(::Type{Bool}) = UInt

#@ base/multinverses.jl:9-9
unsigned(::Type{Int8}) = UInt8

#@ base/multinverses.jl:10-10
unsigned(::Type{Int16}) = UInt16

#@ base/multinverses.jl:11-11
unsigned(::Type{Int32}) = UInt32

#@ base/multinverses.jl:12-12
unsigned(::Type{Int64}) = UInt64

#@ base/multinverses.jl:13-13
unsigned(::Type{Int128}) = UInt128

#@ base/multinverses.jl:14-14
unsigned(::Type{T}) where {T<:Unsigned} = T

#@ base/multinverses.jl:15-15
unsigned(::Type{Union{}}, slurp...) = throw(MethodError(unsigned, (Union{}, slurp...)))

#@ base/multinverses.jl:17-17
abstract type  MultiplicativeInverse{T} <: Number end

#@ base/multinverses.jl:47-89
struct SignedMultiplicativeInverse{T<:Signed} <: MultiplicativeInverse{T}
    divisor::T
    multiplier::T
    addmul::Int8
    shift::UInt8

    function SignedMultiplicativeInverse{T}(d::T) where T<:Signed
        d == 0 && throw(ArgumentError("cannot compute magic for d == $d"))
        signedmin = unsigned(typemin(T))
        UT = unsigned(T)

        # Algorithm from Hacker's Delight, section 10-4
        ad = unsigned(abs(d))
        t = signedmin + signbit(d)
        anc = t - one(UT) - rem(t, ad)   # absolute value of nc
        p = Core.bitsizeof(d) - 1
        q1, r1 = divrem(signedmin, anc)
        q2, r2 = divrem(signedmin, ad)
        while true
            p += 1                       # loop until we find a satisfactory p
            # update q1, r1 = divrem(2^p, abs(nc))
            q1 = q1<<1
            r1 = r1<<1
            if r1 >= anc                 # must be unsigned comparison
                q1 = q1 +% one(UT)
                r1 -= anc
            end
            # update q2, r2 = divrem(2^p, abs(d))
            q2 = q2<<1
            r2 = r2<<1
            if r2 >= ad
                q2 = q2 +% one(UT)
                r2 -= ad
            end
            delta = ad - r2
            (q1 < delta || (q1 == delta && r1 == 0)) || break
        end

        m = flipsign((q2 +% one(UT)) % T, d)  # resulting magic number
        s = p - Core.bitsizeof(d)            # resulting shift
        new(d, m, d > 0 && m < 0 ? Int8(1) : d < 0 && m > 0 ? Int8(-1) : Int8(0), UInt8(s))
    end
end

#@ base/multinverses.jl:90-90
SignedMultiplicativeInverse(x::Signed) = SignedMultiplicativeInverse{typeof(x)}(x)

#@ base/multinverses.jl:92-134
struct UnsignedMultiplicativeInverse{T<:Unsigned} <: MultiplicativeInverse{T}
    divisor::T
    multiplier::T
    add::Bool
    shift::UInt8

    function UnsignedMultiplicativeInverse{T}(d::T) where T<:Unsigned
        d == 0 && throw(ArgumentError("cannot compute magic for d == $d"))
        add = false
        signedmin = one(d) << (Core.bitsizeof(d)-1)
        signedmax = signedmin - one(T)
        allones = (zero(d) -% one(T)) % T

        nc = allones - rem(convert(T, allones - d), d)
        p = Core.bitsizeof(d) - 1
        q1, r1 = divrem(signedmin, nc)
        q2, r2 = divrem(signedmax, d)
        while true
            p += 1
            if r1 >= convert(T, nc - r1)
                q1 = q1 +% q1 +% one(T)
                r1 = r1 +% r1 -% nc
            else
                q1 = q1 +% q1
                r1 = r1 +% r1
            end
            if convert(T, r2 +% one(T)) >= convert(T, d -% r2)
                add |= q2 >= signedmax
                q2 = q2 +% q2 +% one(T)
                r2 = r2 +% r2 +% one(T) -% d
            else
                add |= q2 >= signedmin
                q2 = q2 +% q2
                r2 = r2 +% r2 +% one(T)
            end
            delta = d -% one(T) -% r2
            (p < 2*Core.bitsizeof(d) && (q1 < delta || (q1 == delta && r1 == 0))) || break
        end
        m = q2 +% one(T)             # resulting magic number
        s = p - Core.bitsizeof(d) - add    # resulting shift
        new(d, m, add, s % UInt8)
    end
end

#@ base/multinverses.jl:135-135
UnsignedMultiplicativeInverse(x::Unsigned) = UnsignedMultiplicativeInverse{typeof(x)}(x)

#@ base/multinverses.jl:137-141
function div(a::T, b::SignedMultiplicativeInverse{T}) where T
    x = mul_hi(a, b.multiplier)
    x = x +% ((a *% b.addmul) % T)
    ifelse(abs(b.divisor) == 1, a*b.divisor, (signbit(x) + (x >> b.shift)) % T)
end

#@ base/multinverses.jl:142-146
function div(a::T, b::UnsignedMultiplicativeInverse{T}) where T
    x = mul_hi(a, b.multiplier)
    x = ifelse(b.add, convert(T, convert(T, (convert(T, a -% x) >>> 1)) +% x), x)
    ifelse(b.divisor == 1, a, x >>> b.shift)
end

#@ base/multinverses.jl:148-149
rem(a::T, b::MultiplicativeInverse{T}) where {T} =
    a - div(a, b)*b.divisor

#@ base/multinverses.jl:151-154
function divrem(a::T, b::MultiplicativeInverse{T}) where T
    d = div(a, b)
    (d, a - d*b.divisor)
end

#@ base/multinverses.jl:156-156
mod(a::T, b::UnsignedMultiplicativeInverse{T}) where {T} = rem(a, b)

#@ base/multinverses.jl:158-161
function mod(a::T, b::SignedMultiplicativeInverse{T}) where {T}
    r = rem(a, b)
    return (iszero(r) || signbit(r) == signbit(b.divisor)) ? r : r + b.divisor
end

#@ base/multinverses.jl:163-163
multiplicativeinverse(x::Signed) = SignedMultiplicativeInverse(x)

#@ base/multinverses.jl:164-164
multiplicativeinverse(x::Unsigned) = UnsignedMultiplicativeInverse(x)
