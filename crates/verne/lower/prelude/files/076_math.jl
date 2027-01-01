# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/math.jl:32-35
@noinline function throw_complex_domainerror(f::Symbol, x)
    throw(DomainError(x,
        LazyString(f," was called with a negative real argument but will only return a complex result if called with a complex argument. Try ", f,"(Complex(x)).")))
end

#@ base/math.jl:36-39
@noinline function throw_complex_domainerror_neg1(f::Symbol, x)
    throw(DomainError(x,
        LazyString(f," was called with a real argument < -1 but will only return a complex result if called with a complex argument. Try ", f,"(Complex(x)).")))
end

#@ base/math.jl:40-42
@noinline function throw_finite_domainerror(f::Symbol, x)
    throw(DomainError(x, LazyString("`", f, "(x)` is only defined for finite `x`.")))
end

#@ base/math.jl:43-48
@noinline function throw_exp_domainerror(x)
    throw(DomainError(x, LazyString(
        "Exponentiation yielding a complex result requires a ",
        "complex argument.\nReplace x^y with (x+0im)^y, ",
        "Complex(x)^y, or similar.")))
end

#@ base/math.jl:75-86
function evalpoly(x, p::Tuple)
    if @generated
        N = length(p.parameters::Core.SimpleVector)
        ex = :(p[end])
        for i in N-1:-1:1
            ex = :(muladd(x, $ex, p[$i]))
        end
        ex
    else
        _evalpoly(x, p)
    end
end

#@ base/math.jl:88-88
evalpoly(x, p::AbstractVector) = _evalpoly(x, p)

#@ base/math.jl:90-98
function _evalpoly(x, p)
    Base.require_one_based_indexing(p)
    N = length(p)
    ex = p[end]
    for i in N-1:-1:1
        ex = muladd(x, ex, p[i])
    end
    ex
end

#@ base/math.jl:100-124
function evalpoly(z::Complex, p::Tuple)
    if @generated
        N = length(p.parameters)
        a = :(p[end])
        b = :(p[end-1])
        as = []
        for i in N-2:-1:1
            ai = Symbol("a", i)
            push!(as, :($ai = $a))
            a = :(muladd(r, $ai, $b))
            b = :(muladd(-s, $ai, p[$i]))
        end
        ai = :a0
        push!(as, :($ai = $a))
        Expr(:block,
             :(x = real(z)),
             :(y = imag(z)),
             :(r = x + x),
             :(s = muladd(x, x, y*y)),
             as...,
             :(muladd($ai, z, $b)))
    else
        _evalpoly(z, p)
    end
end

#@ base/math.jl:125-125
evalpoly(z::Complex, p::Tuple{<:Any}) = p[1]

#@ base/math.jl:128-128
evalpoly(z::Complex, p::AbstractVector) = _evalpoly(z, p)

#@ base/math.jl:130-148
function _evalpoly(z::Complex, p)
    Base.require_one_based_indexing(p)
    length(p) == 1 && return p[1]
    N = length(p)
    a = p[end]
    b = p[end-1]

    x = real(z)
    y = imag(z)
    r = 2x
    s = muladd(x, x, y*y)
    for i in N-2:-1:1
        ai = a
        a = muladd(r, ai, b)
        b = muladd(-s, ai, p[i])
    end
    ai = a
    muladd(ai, z, b)
end

#@ base/math.jl:196-201
@inline function exthorner(x::T, p::Tuple{T,T,T}) where T<:Union{Float32,Float64}
    hi, lo = p[lastindex(p)], zero(x)
    hi, lo = _exthorner(2, x, p, hi, lo)
    hi, lo = _exthorner(1, x, p, hi, lo)
    return hi, lo
end

#@ base/math.jl:203-210
@inline function _exthorner(i::Int, x::T, p::Tuple{T,T,T}, hi::T, lo::T) where T<:Union{Float32,Float64}
    i == 2 || i == 1 || error("unexpected index")
    pi = p[i]
    prod, err = two_mul(hi,x)
    hi = pi+prod
    lo = fma(lo, x, prod - (hi - pi) + err)
    return hi, lo
end

#@ base/math.jl:213-215
function _180_over_pi(z::AbstractFloat)
    180 / oftype(z, pi)
end

#@ base/math.jl:216-218
function _pi_over_180(z::AbstractFloat)
    oftype(z, pi) / 180
end

#@ base/math.jl:221-221
_180_over_pi(::Float16) = Float16(57.28)

#@ base/math.jl:222-222
_180_over_pi(::Float32) = 57.29578f0

#@ base/math.jl:223-223
_pi_over_180(::Float16) = Float16(0.01746)

#@ base/math.jl:238-238
rad2deg(z::AbstractFloat) = z * _180_over_pi(z)

#@ base/math.jl:253-253
deg2rad(z::AbstractFloat) = z * _pi_over_180(z)

#@ base/math.jl:254-254
rad2deg(z::Real) = rad2deg(float(z))

#@ base/math.jl:255-255
deg2rad(z::Real) = deg2rad(float(z))

#@ base/math.jl:256-256
rad2deg(z::Number) = (z/pi)*180

#@ base/math.jl:257-257
deg2rad(z::Number) = (z*pi)/180

#@ base/math.jl:259-259
log(b::T, x::T) where {T<:Number} = log(x)/log(b)

#@ base/math.jl:304-304
log(b::Number, x::Number) = log(promote(b,x)...)

#@ base/math.jl:419-419
@inline nan_dom_err(out, x) = isnan(out) & !isnan(x) ? throw(DomainError(x, "NaN result for non-NaN input.")) : out

#@ base/math.jl:649-652
@inline function sqrt(x::IEEEFloat)
    x < zero(x) && throw_complex_domainerror(:sqrt, x)
    sqrt_llvm(x)
end

#@ base/math.jl:705-705
fourthroot(x::Number) = sqrt(sqrt(x))

#@ base/math.jl:749-749
hypot(x::Number) = abs(float(x))

#@ base/math.jl:750-750
hypot(x::Number, y::Number) = _hypot(float.(promote(x, y))...)

#@ base/math.jl:751-751
hypot(x::Number, y::Number, xs::Number...) = _hypot(float.(promote(x, y, xs...)))

#@ base/math.jl:752-806
function _hypot(x, y)
    # preserves unit
    axu = abs(x)
    ayu = abs(y)

    # unitless
    ax = axu / oneunit(axu)
    ay = ayu / oneunit(ayu)

    # Return Inf if either or both inputs is Inf (Compliance with IEEE754)
    if isinf(ax) || isinf(ay)
        return typeof(axu)(Inf)
    end

    # Order the operands
    if ay > ax
        axu = ayu
        ax, ay = ay, ax
    end

    # Widely varying operands
    if ay <= ax*sqrt(eps(typeof(ax))/2)  #Note: This also gets ay == 0
        return axu
    end

    # Operands do not vary widely
    scale = eps(typeof(ax))*sqrt(floatmin(ax))  #Rescaling constant
    if ax > sqrt(floatmax(ax)/2)
        ax = ax*scale
        ay = ay*scale
        scale = inv(scale)
    elseif ay < sqrt(floatmin(ax))
        ax = ax/scale
        ay = ay/scale
    else
        scale = oneunit(scale)
    end
    h = sqrt(muladd(ax, ax, ay*ay))
    # This branch is correctly rounded but requires a native hardware fma.
    if Core.Intrinsics.have_fma(typeof(h))
        hsquared = h*h
        axsquared = ax*ax
        h -= (fma(-ay, ay, hsquared-axsquared) + fma(h, h,-hsquared) - fma(ax, ax, -axsquared))/(2*h)
    # This branch is within one ulp of correctly rounded.
    else
        if h <= 2*ay
            delta = h-ay
            h -= muladd(delta, delta-2*(ax-ay), ax*(2*delta - ax))/(2*h)
        else
            delta = h-ax
            h -= muladd(delta, delta, muladd(ay, (4*delta - ay), 2*delta*(ax - 2*ay)))/(2*h)
        end
    end
    return h*scale*oneunit(axu)
end

#@ base/math.jl:809-815
@assume_effects :nothrow @inline function _hypot(x::Float32, y::Float32)
    if isinf(x) || isinf(y)
        return Inf32
    end
    _x, _y = Float64(x), Float64(y)
    return Float32(sqrt(muladd(_x, _x, _y*_y)))
end

#@ base/math.jl:816-822
@assume_effects :nothrow @inline function _hypot(x::Float16, y::Float16)
    if isinf(x) || isinf(y)
        return Inf16
    end
    _x, _y = Float32(x), Float32(y)
    return Float16(sqrt(muladd(_x, _x, _y*_y)))
end

#@ base/math.jl:823-823
_hypot(x::ComplexF16, y::ComplexF16) = Float16(_hypot(ComplexF32(x), ComplexF32(y)))

#@ base/math.jl:850-850
atan(y::Real, x::Real) = atan(promote(float(y),float(x))...)

#@ base/math.jl:851-851
atan(y::T, x::T) where {T<:AbstractFloat} = Base.no_op_err("atan", T)

#@ base/math.jl:853-853
_isless(x::T, y::T) where {T<:AbstractFloat} = (x < y) || (signbit(x) > signbit(y))

#@ base/math.jl:854-854
min(x::T, y::T) where {T<:AbstractFloat} = isnan(x) || ~isnan(y) && _isless(x, y) ? x : y

#@ base/math.jl:855-855
max(x::T, y::T) where {T<:AbstractFloat} = isnan(x) || ~isnan(y) && _isless(y, x) ? x : y

#@ base/math.jl:856-856
minmax(x::T, y::T) where {T<:AbstractFloat} = min(x, y), max(x, y)

#@ base/math.jl:858-858
min(x::T, y::T) where {T<:IEEEFloat} = min_float(x, y)

#@ base/math.jl:859-859
max(x::T, y::T) where {T<:IEEEFloat} = max_float(x, y)

#@ base/math.jl:874-917
function ldexp(x::T, e::Integer) where T<:IEEEFloat
    xu = reinterpret(Unsigned, x)
    xs = xu & ~sign_mask(T)
    xs >= exponent_mask(T) && return x # NaN or Inf
    k = (xs >> significand_bits(T)) % Int
    if k == 0 # x is subnormal
        xs == 0 && return x # +-0
        m = leading_zeros(xs) - exponent_bits(T)
        ys = xs << unsigned(m)
        xu = ys | (xu & sign_mask(T))
        k = 1 - m
        # underflow, otherwise may have integer underflow in the following n + k
        e < -50000 && return flipsign(T(0.0), x)
    end
    # For cases where e of an Integer larger than Int make sure we properly
    # overflow/underflow; this is optimized away otherwise.
    if e > typemax(Int)
        return flipsign(T(Inf), x)
    elseif e < typemin(Int)
        return flipsign(T(0.0), x)
    end
    n = e % Int
    k = k +% n
    # overflow, if k is larger than maximum possible exponent
    if k >= exponent_raw_max(T)
        return flipsign(T(Inf), x)
    end
    if k > 0 # normal case
        xu = (xu & ~exponent_mask(T)) | (rem(k, uinttype(T)) << significand_bits(T))
        return reinterpret(T, xu)
    else # subnormal case
        # results with k == -significand_bits(T) are at least nextfloat(zero(T))/2, so may round up
        if k <= -significand_bits(T) - 1 # underflow
            # overflow, for the case of integer overflow in n + k
            e > 50000 && return flipsign(T(Inf), x)
            return flipsign(T(0.0), x)
        end
        k += significand_bits(T) + 1
        # z = T(2.0) ^ (-significand_bits(T) - 1)
        z = reinterpret(T, rem(exponent_bias(T)-significand_bits(T)-1, uinttype(T)) << significand_bits(T))
        xu = (xu & ~exponent_mask(T)) | (rem(k, uinttype(T)) << significand_bits(T))
        return z*reinterpret(T, xu)
    end
end

#@ base/math.jl:918-918
ldexp(x::Float16, q::Integer) = Float16(ldexp(Float32(x), q))
