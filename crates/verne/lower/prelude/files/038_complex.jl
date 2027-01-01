# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/complex.jl:88-88
real(x::Real) = x

#@ base/complex.jl:89-89
imag(x::Real) = zero(x)

#@ base/complex.jl:102-102
reim(z) = (real(z), imag(z))

#@ base/complex.jl:120-120
real(T::Type) = typeof(real(zero(T)))

#@ base/complex.jl:121-121
real(::Type{T}) where {T<:Real} = T

#@ base/complex.jl:123-123
real(::Type{Union{}}) = Union{}

#@ base/complex.jl:124-124
real(::Type{Union{}}, slurp...) = throw(MethodError(real, (Union{}, slurp...)))

#@ base/complex.jl:148-148
isreal(x::Real) = true

#@ base/complex.jl:169-169
complex(x::Real) = Complex(x)

#@ base/complex.jl:170-170
complex(x::Real, y::Real) = Complex(x, y)

#@ base/complex.jl:190-190
complex(::Type{T}) where {T<:Real} = Complex{T}

#@ base/complex.jl:192-192
complex(::Type{Union{}}) = Union{}

#@ base/complex.jl:195-195
complex(::Type{Union{}}, slurp...) = throw(MethodError(complex, (Union{}, slurp...)))

#@ base/complex.jl:256-256
const h_imag = 0x32a7a07f3e7cd1f9 % UInt

#@ base/complex.jl:257-257
const hash_0_imag = hash(0, h_imag)

#@ base/complex.jl:303-303
_mulsub(a, b, c) = _mulsub(promote(a, b, c)...)

#@ base/complex.jl:304-304
_mulsub(a::T, b::T, c::T) where {T<:Real} = muladd(a, b, -c)

#@ base/complex.jl:305-305
_muladdz(a, b, c) = _muladdz(promote(a, b, c)...)

#@ base/complex.jl:306-306
_muladdz(a::T, b::T, c::T) where {T<:Real} = a * b

#@ base/complex.jl:426-434
@inline function cdiv(a::Float64, b::Float64, c::Float64, d::Float64)
    if abs(d)<=abs(c)
        p,q = robust_cdiv1(a,b,c,d)
    else
        p,q = robust_cdiv1(b,a,d,c)
        q = -q
    end
    return p,q
end

#@ base/complex.jl:435-440
@noinline function scaling_cdiv(a::Float64, b::Float64, c::Float64, d::Float64, ab::Float64, cd::Float64)
    # this over/underflow functionality is outlined for performance, cf. #29688
    a,b,c,d,s = scaleargs_cdiv(a,b,c,d,ab,cd)
    p,q = cdiv(a,b,c,d)
    return p*s,q*s
end

#@ base/complex.jl:441-461
function scaleargs_cdiv(a::Float64, b::Float64, c::Float64, d::Float64, ab::Float64, cd::Float64)
    ϵ      = eps(Float64)
    halfov = 0.5*floatmax(Float64)
    twounϵ = floatmin(Float64)*2.0/ϵ
    bs     = 2.0/(ϵ*ϵ)

    # scaling
    s = 1.0
    if ab >= halfov
        a*=0.5; b*=0.5; s*=2.0  # scale down a,b
    elseif ab <= twounϵ
        a*=bs;  b*=bs;  s/=bs   # scale up a,b
    end
    if cd >= halfov
        c*=0.5; d*=0.5; s*=0.5  # scale down c,d
    elseif cd <= twounϵ
        c*=bs;  d*=bs;  s*=bs   # scale up c,d
    end

    return a,b,c,d,s
end

#@ base/complex.jl:462-468
@inline function robust_cdiv1(a::Float64, b::Float64, c::Float64, d::Float64)
    r = d/c
    t = 1.0/(c+d*r)
    p = robust_cdiv2(a,b,c,d,r,t)
    q = robust_cdiv2(b,-a,c,d,r,t)
    return p,q
end

#@ base/complex.jl:469-476
function robust_cdiv2(a::Float64, b::Float64, c::Float64, d::Float64, r::Float64, t::Float64)
    if r != 0
        br = b*r
        return (br != 0 ? (a+br)*t : a*t + (b*t)*r)
    else
        return (a + d*(b/c)) * t
    end
end

#@ base/complex.jl:513-519
function robust_cinv(c::Float64, d::Float64)
    r = d/c
    z = muladd(d, r, c)
    p = 1.0/z
    q = -r/z
    return p, q
end

#@ base/complex.jl:521-533
function ssqs(x::T, y::T) where T<:Real
    k::Int = 0
    ρ = x*x + y*y
    if !isfinite(ρ) && (isinf(x) || isinf(y))
        ρ = convert(T, Inf)
    elseif isinf(ρ) || (ρ==0 && (x!=0 || y!=0)) || ρ<nextfloat(zero(T))/(2*eps(T)^2)
        m::T = max(abs(x), abs(y))
        k = m==0 ? 0 : exponent(m)
        xk, yk = ldexp(x,-k), ldexp(y,-k)
        ρ = xk*xk + yk*yk
    end
    ρ, k
end

#@ base/complex.jl:588-588
function cis end

#@ base/complex.jl:589-592
function cis(theta::Real)
    s, c = sincos(theta)
    Complex(c, s)
end

#@ base/complex.jl:619-619
function cispi end

#@ base/complex.jl:620-620
cispi(theta::Real) = Complex(reverse(sincospi(theta))...)
