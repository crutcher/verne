# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/twiceprecision.jl:718-734
function _linspace(::Type{T}, start_n::Integer, stop_n::Integer, len::Integer, den::Integer) where T<:IEEEFloat
    len = len + 0 # promote with Int
    len < 2 && return _linspace1(T, start_n/den, stop_n/den, len)
    L = typeof(len)
    start_n == stop_n && return steprangelen_hp(T, (start_n, den), (zero(start_n), den), 0, len, oneunit(L))
    tmin = -start_n/(Float64(stop_n) - Float64(start_n))
    imin = round(typeof(len), tmin*(len-1)+1)
    imin = clamp(imin, oneunit(L), len)
    W = widen(L)
    start_n = W(start_n)
    stop_n = W(stop_n)
    ref_num = W(len-imin) * start_n + W(imin-1) * stop_n
    ref_denom = W(len-1) * den
    ref = (ref_num, ref_denom)
    step_full = (stop_n - start_n, ref_denom)
    steprangelen_hp(T, ref, step_full, nbitslen(T, len, imin), len, imin)
end

#@ base/twiceprecision.jl:737-750
function _linspace1(::Type{T}, start, stop, len::Integer) where T<:IEEEFloat
    len >= 0 || throw(ArgumentError("range($start, stop=$stop, length=$len): negative length"))
    if len <= 1
        len == 1 && (start == stop || throw(ArgumentError("range($start, stop=$stop, length=$len): endpoints differ")))
        # Ensure that first(r)==start and last(r)==stop even for len==0
        # The output type must be consistent with steprangelen_hp
        if T<:Union{Float32,Float16}
            return StepRangeLen{T}(Float64(start), Float64(start) - Float64(stop), len, 1)
        else # T == Float64
            return StepRangeLen(TwicePrecision(start, zero(T)), TwicePrecision(start, -stop), len, 1)
        end
    end
    throw(ArgumentError("should only be called for len < 2, got $len"))
end

#@ base/twiceprecision.jl:757-772
function rat(x)
    y = x
    a = d = 1
    b = c = 0
    m = maxintfloat(narrow(typeof(x)), Int)
    while abs(y) <= m
        f = trunc(Int, y)
        y -= f
        a, c = f*a + c, a
        b, d = f*b + d, b
        max(abs(a), abs(b)) <= convert(Int,m) || return c, d
        oftype(x,a)/oftype(x,b) == x && break
        y = inv(y)
    end
    return a, b
end

#@ base/twiceprecision.jl:775-775
lcm_unchecked(a::T, b::T) where T<:Integer = a * div(b, gcd(a, b))

#@ base/twiceprecision.jl:777-777
narrow(::Type{T}) where {T<:AbstractFloat} = Float64

#@ base/twiceprecision.jl:778-778
narrow(::Type{Float64}) = Float32

#@ base/twiceprecision.jl:779-779
narrow(::Type{Float32}) = Float16

#@ base/twiceprecision.jl:780-780
narrow(::Type{Float16}) = Float16

#@ base/twiceprecision.jl:782-785
function _tp_prod(t::TwicePrecision, x, y...)
    @inline
    _tp_prod(t * x, y...)
end

#@ base/twiceprecision.jl:786-786
_tp_prod(t::TwicePrecision) = t

#@ base/twiceprecision.jl:787-788
<(x::TwicePrecision{T}, y::TwicePrecision{T}) where {T} =
    x.hi < y.hi || ((x.hi == y.hi) & (x.lo < y.lo))

#@ base/twiceprecision.jl:790-790
isbetween(a, x, b) = a <= x <= b || b <= x <= a

#@ base/twiceprecision.jl:794-794
_exp_allowing_twice64(x::Number) = exp(x)

#@ base/twiceprecision.jl:795-795
_exp_allowing_twice64(x::TwicePrecision{Float64}) = Math.exp_impl(x.hi, x.lo, Val(:ℯ))

#@ base/twiceprecision.jl:798-806
function _log_twice64_unchecked(x::Float64)
    xu = reinterpret(UInt64, x)
    if xu < (UInt64(1)<<52) # x is subnormal
        xu = reinterpret(UInt64, x * 0x1p52) # normalize x
        xu &= ~sign_mask(Float64)
        xu -%= (UInt64(52) << 52) # mess with the exponent
    end
    TwicePrecision(Math._log_ext(xu)...)
end
