# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/complex.jl:13-16
struct Complex{T<:Real} <: Number
    re::T
    im::T
end

#@ base/complex.jl:17-17
Complex(x::Real, y::Real) = Complex(promote(x,y)...)

#@ base/complex.jl:18-18
Complex(x::Real) = Complex(x, zero(x))

#@ base/complex.jl:38-38
const ComplexF64  = Complex{Float64}

#@ base/complex.jl:39-39
const ComplexF32  = Complex{Float32}

#@ base/complex.jl:40-40
const ComplexF16  = Complex{Float16}

#@ base/complex.jl:42-42
Complex{T}(x::Real) where {T<:Real} = Complex{T}(x,0)

#@ base/complex.jl:43-43
Complex{T}(z::Complex) where {T<:Real} = Complex{T}(real(z),imag(z))

#@ base/complex.jl:47-47
Complex(z::Complex) = z

#@ base/complex.jl:49-50
promote_rule(::Type{Complex{T}}, ::Type{S}) where {T<:Real,S<:Real} =
    Complex{promote_type(T,S)}

#@ base/complex.jl:51-52
promote_rule(::Type{Complex{T}}, ::Type{Complex{S}}) where {T<:Real,S<:Real} =
    Complex{promote_type(T,S)}

#@ base/complex.jl:54-54
widen(::Type{Complex{T}}) where {T} = Complex{widen(T)}

#@ base/complex.jl:56-56
float(::Type{Complex{T}}) where {T<:AbstractFloat} = Complex{T}

#@ base/complex.jl:57-57
float(::Type{Complex{T}}) where {T} = Complex{float(T)}

#@ base/complex.jl:72-72
real(z::Complex) = z.re

#@ base/complex.jl:87-87
imag(z::Complex) = z.im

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

#@ base/complex.jl:122-122
real(C::Type{<:Complex}) = fieldtype(C, 1)

#@ base/complex.jl:123-123
real(::Type{Union{}}) = Union{}

#@ base/complex.jl:124-124
real(::Type{Union{}}, slurp...) = throw(MethodError(real, (Union{}, slurp...)))

#@ base/complex.jl:148-148
isreal(x::Real) = true

#@ base/complex.jl:149-149
isreal(z::Complex) = iszero(imag(z))

#@ base/complex.jl:150-150
isinteger(z::Complex) = isreal(z) & isinteger(real(z))

#@ base/complex.jl:151-151
isfinite(z::Complex) = isfinite(real(z)) & isfinite(imag(z))

#@ base/complex.jl:152-152
isnan(z::Complex) = isnan(real(z)) | isnan(imag(z))

#@ base/complex.jl:153-153
isinf(z::Complex) = isinf(real(z)) | isinf(imag(z))

#@ base/complex.jl:154-154
iszero(z::Complex) = iszero(real(z)) & iszero(imag(z))

#@ base/complex.jl:155-155
isone(z::Complex) = isone(real(z)) & iszero(imag(z))

#@ base/complex.jl:168-168
complex(z::Complex) = z

#@ base/complex.jl:169-169
complex(x::Real) = Complex(x)

#@ base/complex.jl:170-170
complex(x::Real, y::Real) = Complex(x, y)

#@ base/complex.jl:190-190
complex(::Type{T}) where {T<:Real} = Complex{T}

#@ base/complex.jl:191-191
complex(::Type{Complex{T}}) where {T<:Real} = Complex{T}

#@ base/complex.jl:192-192
complex(::Type{Union{}}) = Union{}

#@ base/complex.jl:195-195
complex(::Type{Union{}}, slurp...) = throw(MethodError(complex, (Union{}, slurp...)))

#@ base/complex.jl:197-197
flipsign(x::Complex, y::Real) = ifelse(signbit(y), -x, x)

#@ base/complex.jl:242-242
bswap(z::Complex) = Complex(bswap(real(z)), bswap(imag(z)))

#@ base/complex.jl:246-246
==(z::Complex, w::Complex) = (real(z) == real(w)) & (imag(z) == imag(w))

#@ base/complex.jl:247-247
==(z::Complex, x::Real) = isreal(z) && real(z) == x

#@ base/complex.jl:248-248
==(x::Real, z::Complex) = isreal(z) && real(z) == x

#@ base/complex.jl:250-250
isequal(z::Complex, w::Complex) = isequal(real(z),real(w))::Bool & isequal(imag(z),imag(w))::Bool

#@ base/complex.jl:251-251
isequal(z::Complex, w::Real) = isequal(real(z),w)::Bool & isequal(imag(z),zero(w))::Bool

#@ base/complex.jl:252-252
isequal(z::Real, w::Complex) = isequal(z,real(w))::Bool & isequal(zero(z),imag(w))::Bool

#@ base/complex.jl:254-254
in(x::Complex, r::AbstractRange{<:Real}) = isreal(x) && real(x) in r

#@ base/complex.jl:256-256
const h_imag = 0x32a7a07f3e7cd1f9 % UInt

#@ base/complex.jl:259-263
function hash(z::Complex, h::UInt)
    # TODO: with default argument specialization, this would be better:
    # hash(real(z), h ⊻ hash(imag(z), h ⊻ h_imag) ⊻ hash(0, h ⊻ h_imag))
    hash(real(z), h ⊻ hash(imag(z), h_imag) ⊻ hash_0_imag)
end

#@ base/complex.jl:280-280
conj(z::Complex) = Complex(real(z),-imag(z))

#@ base/complex.jl:281-281
abs(z::Complex)  = hypot(real(z), imag(z))

#@ base/complex.jl:282-282
abs2(z::Complex) = real(z)*real(z) + imag(z)*imag(z)

#@ base/complex.jl:283-287
function inv(z::Complex)
    c, d = reim(z)
    (isinf(c) | isinf(d)) && return complex(copysign(zero(c), c), flipsign(-zero(d), d))
    complex(c, -d)/(c * c + d * d)
end

#@ base/complex.jl:290-290
+(z::Complex) = Complex(+real(z), +imag(z))

#@ base/complex.jl:291-291
-(z::Complex) = Complex(-real(z), -imag(z))

#@ base/complex.jl:292-292
+(z::Complex, w::Complex) = Complex(real(z) + real(w), imag(z) + imag(w))

#@ base/complex.jl:293-293
-(z::Complex, w::Complex) = Complex(real(z) - real(w), imag(z) - imag(w))

#@ base/complex.jl:294-295
*(z::Complex, w::Complex) = Complex(real(z) * real(w) - imag(z) * imag(w),
                                    real(z) * imag(w) + imag(z) * real(w))

#@ base/complex.jl:297-297
-%(z::Complex) = Complex(-%(real(z)), -%(imag(z)))

#@ base/complex.jl:298-298
+%(z::Complex, w::Complex) = Complex(real(z) +% real(w), imag(z) +% imag(w))

#@ base/complex.jl:299-299
-%(z::Complex, w::Complex) = Complex(real(z) -% real(w), imag(z) -% imag(w))

#@ base/complex.jl:300-301
*%(z::Complex, w::Complex) = Complex(real(z) *% real(w) -% imag(z) *% imag(w),
                                     real(z) *% imag(w) +% imag(z) *% real(w))

#@ base/complex.jl:303-303
_mulsub(a, b, c) = _mulsub(promote(a, b, c)...)

#@ base/complex.jl:304-304
_mulsub(a::T, b::T, c::T) where {T<:Real} = muladd(a, b, -c)

#@ base/complex.jl:305-305
_muladdz(a, b, c) = _muladdz(promote(a, b, c)...)

#@ base/complex.jl:306-306
_muladdz(a::T, b::T, c::T) where {T<:Real} = a * b

#@ base/complex.jl:307-309
muladd(z::Complex, w::Complex, x::Complex) =
    Complex(muladd(real(z), real(w), -_mulsub(imag(z), imag(w), real(x))),
            muladd(real(z), imag(w), muladd(imag(z), real(w), imag(x))))

#@ base/complex.jl:313-313
+(x::Bool, z::Complex{Bool}) = Complex(x + real(z), imag(z))

#@ base/complex.jl:314-314
+(z::Complex{Bool}, x::Bool) = Complex(real(z) + x, imag(z))

#@ base/complex.jl:315-315
-(x::Bool, z::Complex{Bool}) = Complex(x - real(z), - imag(z))

#@ base/complex.jl:316-316
-(z::Complex{Bool}, x::Bool) = Complex(real(z) - x, imag(z))

#@ base/complex.jl:317-317
*(x::Bool, z::Complex{Bool}) = Complex(x * real(z), x * imag(z))

#@ base/complex.jl:318-318
*(z::Complex{Bool}, x::Bool) = Complex(real(z) * x, imag(z) * x)

#@ base/complex.jl:320-320
+(x::Bool, z::Complex) = Complex(x + real(z), imag(z))

#@ base/complex.jl:321-321
+(z::Complex, x::Bool) = Complex(real(z) + x, imag(z))

#@ base/complex.jl:322-322
-(x::Bool, z::Complex) = Complex(x - real(z), - imag(z))

#@ base/complex.jl:323-323
-(z::Complex, x::Bool) = Complex(real(z) - x, imag(z))

#@ base/complex.jl:324-324
*(x::Bool, z::Complex) = Complex(x * real(z), x * imag(z))

#@ base/complex.jl:325-325
*(z::Complex, x::Bool) = Complex(real(z) * x, imag(z) * x)

#@ base/complex.jl:327-327
+(x::Real, z::Complex{Bool}) = Complex(x + real(z), imag(z))

#@ base/complex.jl:328-328
+(z::Complex{Bool}, x::Real) = Complex(real(z) + x, imag(z))

#@ base/complex.jl:329-333
function -(x::Real, z::Complex{Bool})
    # we don't want the default type for -(Bool)
    re = x-real(z)
    Complex(re, - oftype(re, imag(z)))
end

#@ base/complex.jl:334-334
-(z::Complex{Bool}, x::Real) = Complex(real(z) - x, imag(z))

#@ base/complex.jl:335-335
*(x::Real, z::Complex{Bool}) = Complex(x * real(z), x * imag(z))

#@ base/complex.jl:336-336
*(z::Complex{Bool}, x::Real) = Complex(real(z) * x, imag(z) * x)

#@ base/complex.jl:339-339
+(x::Real, z::Complex) = Complex(x + real(z), imag(z))

#@ base/complex.jl:340-340
+(z::Complex, x::Real) = Complex(x + real(z), imag(z))

#@ base/complex.jl:341-345
function -(x::Real, z::Complex)
    # we don't want the default type for -(Bool)
    re = x - real(z)
    Complex(re, - oftype(re, imag(z)))
end

#@ base/complex.jl:346-346
-(z::Complex, x::Real) = Complex(real(z) - x, imag(z))

#@ base/complex.jl:347-347
*(x::Real, z::Complex) = Complex(x * real(z), x * imag(z))

#@ base/complex.jl:348-348
*(z::Complex, x::Real) = Complex(x * real(z), x * imag(z))

#@ base/complex.jl:351-351
muladd(z::Complex, x::Real, y::Real) = Complex(muladd(real(z),x,y), _muladdz(imag(z), x, y))

#@ base/complex.jl:352-353
muladd(z::Complex, x::Real, w::Complex) =
    Complex(muladd(real(z),x,real(w)), muladd(imag(z),x,imag(w)))

#@ base/complex.jl:354-354
muladd(x::Real, y::Real, z::Complex) = Complex(muladd(x,y,real(z)), imag(z))

#@ base/complex.jl:355-357
muladd(z::Complex, w::Complex, x::Real) =
    Complex(muladd(real(z), real(w), -_mulsub(imag(z), imag(w), x)),
            muladd(real(z), imag(w), _muladdz(imag(z), real(w), x)))

#@ base/complex.jl:359-359
/(a::R, z::S) where {R<:Real,S<:Complex} = (T = promote_type(R,S); a*inv(T(z)))

#@ base/complex.jl:360-360
/(z::Complex, x::Real) = Complex(real(z)/x, imag(z)/x)

#@ base/complex.jl:362-379
function /(a::Complex{T}, b::Complex{T}) where T<:Real
    are = real(a); aim = imag(a); bre = real(b); bim = imag(b)
    if (isinf(bre) | isinf(bim))
        if isfinite(a)
            return complex(zero(T)*sign(are)*sign(bre), -zero(T)*sign(aim)*sign(bim))
        end
        return T(NaN)+T(NaN)*im
    end
    if abs(bre) <= abs(bim)
        r = bre / bim
        den = bim + r*bre
        Complex((are*r + aim)/den, (aim*r - are)/den)
    else
        r = bim / bre
        den = bre + r*bim
        Complex((are + aim*r)/den, (aim - are*r)/den)
    end
end
