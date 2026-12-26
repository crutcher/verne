# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0367 is one program asking for binomial.
# which on the original calls selected intfuncs.jl:1375.

# base/number.jl:405
one(::Type{T}) where {T<:Number} = convert(T,1)

# base/number.jl:364
zero(::Type{T}) where {T<:Number} = convert(T,0)

# base/intfuncs.jl:1219
hastypemax(::Type{T}) where {T} = applicable(typemax, T) && applicable(typemin, T)

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:44
iszero(x) = x == zero(x) # fallback method

# base/number.jl:22
isinteger(x::Integer) = true

# base/int.jl:161
isodd(n::Real) = isinteger(n) && !iszero(rem(Integer(n), 2))

# base/operators.jl:960
widen(x::T) where {T} = convert(widen(T), x)

# base/int.jl:918
widen(::Type{Int64}) = Int128

# base/number.jl:327
widemul(x::Number, y::Number) = widen(x)*widen(y)

# base/int.jl:10
const BitSigned32_types      = (Int8, Int16, Int32)

# base/int.jl:14
const BitSigned64_types      = (BitSigned32_types..., Int64)

# base/int.jl:18
const BitSigned_types        = (BitSigned64_types..., Int128)

# base/int.jl:34
const BitSigned        = Union{BitSigned_types...}

# base/int.jl:188
# In Main, flipsign_int → Core.Intrinsics.flipsign_int.
flipsign(x::T, y::T) where {T<:BitSigned} = Core.Intrinsics.flipsign_int(x, y)

# base/int.jl:196
copysign(x::Signed, y::Signed)  = flipsign(x, x ⊻ y)

# base/intfuncs.jl:1375-1410
Base.@assume_effects :terminates_locally function binomial(n::T, k::T) where T<:Integer
    n0, k0 = n, k
    k < 0 && return zero(T)
    sgn = one(T)
    if n < 0
        k == one(T) && return n
        # binomial(n, k) == (-1)^k * binomial(k - 1 - n, k). Since 0 <= k <= typemax(T),
        # k - 1 - typemax(T) cannot overflow, so this checks whether k - 1 - n would.
        if hastypemax(T) && n < k - one(T) - typemax(T)
            # binomial(-2, k) == (-1)^k * (k + 1) is the only result that still fits
            n == -2 && return typemin(T)
            throw(OverflowError(LazyString("binomial(", n0, ", ", k0, ") overflows")))
        end
        n = k - one(T) - n
        if isodd(k)
            sgn = -sgn
        end
    end
    k > n && return zero(T)
    (k == 0 || k == n) && return sgn
    k == 1 && return sgn*n
    if k > (n>>1)
        k = (n - k)
    end
    x = nn = n - k + one(T)
    nn += one(T)
    rr = T(2)
    while rr <= k
        xt = div(widemul(x, nn), rr)
        x = xt % T
        x == xt || throw(OverflowError(LazyString("binomial(", n0, ", ", k0, ") overflows")))
        rr += one(T)
        nn += one(T)
    end
    copysign(x, sgn)
end

# Calls
println(binomial(0, 0))
println(binomial(1, 1))
println(binomial(10, 0))
println(binomial(5, 2))
println(binomial(-3, 2))
println(binomial(2, 4))
