# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/irrationals.jl:19-19
abstract type AbstractIrrational <: Real end

#@ base/irrationals.jl:29-29
struct Irrational{sym} <: AbstractIrrational end

#@ base/irrationals.jl:31-31
typemin(::Type{T}) where {T<:Irrational} = T()

#@ base/irrationals.jl:32-32
typemax(::Type{T}) where {T<:Irrational} = T()

#@ base/irrationals.jl:44-44
promote_rule(::Type{<:AbstractIrrational}, ::Type{Float16}) = Float16

#@ base/irrationals.jl:45-45
promote_rule(::Type{<:AbstractIrrational}, ::Type{Float32}) = Float32

#@ base/irrationals.jl:46-46
promote_rule(::Type{<:AbstractIrrational}, ::Type{<:AbstractIrrational}) = Float64

#@ base/irrationals.jl:47-47
promote_rule(::Type{<:AbstractIrrational}, ::Type{T}) where {T<:Real} = promote_type(Float64, T)

#@ base/irrationals.jl:49-57
function promote_rule(::Type{S}, ::Type{T}) where {S<:AbstractIrrational,T<:Number}
    U = promote_type(S, real(T))
    if S <: U
        # prevent infinite recursion
        promote_type(Float64, T)
    else
        promote_type(U, T)
    end
end

#@ base/irrationals.jl:59-59
AbstractFloat(x::AbstractIrrational) = Float64(x)::Float64

#@ base/irrationals.jl:60-60
Float16(x::AbstractIrrational) = Float16(Float32(x)::Float32)

#@ base/irrationals.jl:61-61
Complex{T}(x::AbstractIrrational) where {T<:Real} = Complex{T}(T(x))

#@ base/irrationals.jl:63-71
function _irrational_to_rational_at_current_precision(::Type{T}, x::AbstractIrrational) where {T <: Integer}
    bx = BigFloat(x)
    r = rationalize(T, bx, tol = 0)
    if abs(BigFloat(r) - bx) > eps(bx)
        r
    else
        nothing  # Error is too small, repeat with greater precision.
    end
end

#@ base/irrationals.jl:72-77
function _irrational_to_rational_at_precision(::Type{T}, x::AbstractIrrational, p::Int) where {T <: Integer}
    f = let x = x
        () -> _irrational_to_rational_at_current_precision(T, x)
    end
    setprecision(f, BigFloat, p)
end

#@ base/irrationals.jl:78-90
function _irrational_to_rational_at_current_rounding_mode(::Type{T}, x::AbstractIrrational) where {T <: Integer}
    if T <: BigInt
        _throw_argument_error_irrational_to_rational_bigint()  # avoid infinite loop
    end
    p = 256
    while true
        r = _irrational_to_rational_at_precision(T, x, p)
        if r isa Number
            return r
        end
        p += 32
    end
end

#@ base/irrationals.jl:91-96
function _irrational_to_rational(::Type{T}, x::AbstractIrrational) where {T <: Integer}
    f = let x = x
        () -> _irrational_to_rational_at_current_rounding_mode(T, x)
    end
    setrounding(f, BigFloat, RoundNearest)
end

#@ base/irrationals.jl:97-97
Rational{T}(x::AbstractIrrational) where {T<:Integer} = _irrational_to_rational(T, x)

#@ base/irrationals.jl:98-98
_throw_argument_error_irrational_to_rational_bigint() = throw(ArgumentError("Cannot convert an AbstractIrrational to a Rational{BigInt}: use rationalize(BigInt, x) instead"))

#@ base/irrationals.jl:99-99
Rational{BigInt}(::AbstractIrrational) = _throw_argument_error_irrational_to_rational_bigint()

#@ base/irrationals.jl:101-105
function _irrational_to_float(::Type{T}, x::AbstractIrrational, r::RoundingMode) where T<:Union{Float32,Float64}
    setprecision(BigFloat, 256) do
        T(BigFloat(x)::BigFloat, r)
    end
end

#@ base/irrationals.jl:106-106
(::Type{T})(x::AbstractIrrational, r::RoundingMode) where {T<:Union{Float32,Float64}} = _irrational_to_float(T, x, r)

#@ base/irrationals.jl:108-108
float(::Type{<:AbstractIrrational}) = Float64

#@ base/irrationals.jl:110-110
==(::Irrational{s}, ::Irrational{s}) where {s} = true

#@ base/irrationals.jl:111-111
==(::AbstractIrrational, ::AbstractIrrational) = false

#@ base/irrationals.jl:113-113
<(::Irrational{s}, ::Irrational{s}) where {s} = false

#@ base/irrationals.jl:114-117
function <(x::AbstractIrrational, y::AbstractIrrational)
    Float64(x) != Float64(y) || throw(MethodError(<, (x, y)))
    return Float64(x) < Float64(y)
end

#@ base/irrationals.jl:119-119
<=(::Irrational{s}, ::Irrational{s}) where {s} = true

#@ base/irrationals.jl:120-120
<=(x::AbstractIrrational, y::AbstractIrrational) = x==y || x<y

#@ base/irrationals.jl:123-123
==(x::AbstractIrrational, y::Real) = false

#@ base/irrationals.jl:124-124
==(x::Real, y::AbstractIrrational) = false

#@ base/irrationals.jl:127-127
<(x::AbstractIrrational, y::Float64) = Float64(x,RoundUp) <= y

#@ base/irrationals.jl:128-128
<(x::Float64, y::AbstractIrrational) = x <= Float64(y,RoundDown)

#@ base/irrationals.jl:129-129
<(x::AbstractIrrational, y::Float32) = Float32(x,RoundUp) <= y

#@ base/irrationals.jl:130-130
<(x::Float32, y::AbstractIrrational) = x <= Float32(y,RoundDown)

#@ base/irrationals.jl:131-131
<(x::AbstractIrrational, y::Float16) = Float32(x,RoundUp) <= y

#@ base/irrationals.jl:132-132
<(x::Float16, y::AbstractIrrational) = x <= Float32(y,RoundDown)

#@ base/irrationals.jl:133-135
<(x::AbstractIrrational, y::BigFloat) = setprecision(precision(y)+32) do
    big(x) < y
end

#@ base/irrationals.jl:136-138
<(x::BigFloat, y::AbstractIrrational) = setprecision(precision(x)+32) do
    x < big(y)
end

#@ base/irrationals.jl:140-140
<=(x::AbstractIrrational, y::AbstractFloat) = x < y

#@ base/irrationals.jl:141-141
<=(x::AbstractFloat, y::AbstractIrrational) = x < y

#@ base/irrationals.jl:144-146
function _rationalize_irrational(::Type{T}, x::AbstractIrrational, tol::Real) where {T<:Integer}
    return rationalize(T, big(x), tol=tol)
end

#@ base/irrationals.jl:147-149
function rationalize(::Type{T}, x::AbstractIrrational; tol::Real=0) where {T<:Integer}
    return _rationalize_irrational(T, x, tol)
end

#@ base/irrationals.jl:150-152
function _lessrational(rx::Rational, x::AbstractIrrational)
    return rx < big(x)
end

#@ base/irrationals.jl:153-155
function lessrational(rx::Rational, x::AbstractIrrational)
    return _lessrational(rx, x)
end

#@ base/irrationals.jl:156-164
function <(x::AbstractIrrational, y::Rational{T}) where T
    T <: Unsigned && x < 0.0 && return true
    rx = rationalize(T, x)
    if lessrational(rx, x)
        return rx < y
    else
        return rx <= y
    end
end

#@ base/irrationals.jl:165-173
function <(x::Rational{T}, y::AbstractIrrational) where T
    T <: Unsigned && y < 0.0 && return false
    ry = rationalize(T, y)
    if lessrational(ry, y)
        return x <= ry
    else
        return x < ry
    end
end

#@ base/irrationals.jl:174-182
function <(x::AbstractIrrational, y::Rational{BigInt})
    Float64(x) != Float64(y) && return Float64(x) < Float64(y)
    p = precision(BigFloat) + 32
    @assume_effects :terminates_locally while true
        xf, yf = BigFloat(x; precision=p), BigFloat(y; precision=p)
        xf != yf && return xf < yf
        p *= 2
    end
end

#@ base/irrationals.jl:183-183
<(x::Rational{BigInt}, y::AbstractIrrational) = !(y < x)

#@ base/irrationals.jl:185-185
<=(x::AbstractIrrational, y::Rational) = x < y

#@ base/irrationals.jl:186-186
<=(x::Rational, y::AbstractIrrational) = x < y

#@ base/irrationals.jl:188-188
cmp(::Irrational{s}, ::Irrational{s}) where {s} = 0

#@ base/irrationals.jl:189-189
cmp(x::AbstractIrrational, y::AbstractIrrational) = x < y ? -1 : 1

#@ base/irrationals.jl:190-190
cmp(x::AbstractIrrational, y::Real) = x < y ? -1 : 1

#@ base/irrationals.jl:191-191
cmp(x::Real, y::AbstractIrrational) = x < y ? -1 : 1

#@ base/irrationals.jl:193-193
cmp(<, ::Irrational{s}, ::Irrational{s}) where {s} = 0

#@ base/irrationals.jl:194-194
cmp(<, x::AbstractIrrational, y::AbstractIrrational) = x < y ? -1 : 1

#@ base/irrationals.jl:195-195
cmp(<, x::AbstractIrrational, y::Real) = x < y ? -1 : 1

#@ base/irrationals.jl:196-196
cmp(<, x::Real, y::AbstractIrrational) = x < y ? -1 : 1

#@ base/irrationals.jl:198-198
isfinite(::AbstractIrrational) = true

#@ base/irrationals.jl:199-199
isinteger(::AbstractIrrational) = false

#@ base/irrationals.jl:200-200
iszero(::AbstractIrrational) = false

#@ base/irrationals.jl:201-201
isone(::AbstractIrrational) = false

#@ base/irrationals.jl:203-203
hash(x::Irrational, h::UInt) = 3 *% h -% objectid(x)

#@ base/irrationals.jl:205-205
widen(::Type{T}) where {T<:Irrational} = T

#@ base/irrationals.jl:207-207
zero(::AbstractIrrational) = false

#@ base/irrationals.jl:208-208
zero(::Type{<:AbstractIrrational}) = false

#@ base/irrationals.jl:210-210
one(::AbstractIrrational) = true

#@ base/irrationals.jl:211-211
one(::Type{<:AbstractIrrational}) = true

#@ base/irrationals.jl:213-213
sign(x::AbstractIrrational) = ifelse(x < zero(x), -1.0, 1.0)

#@ base/irrationals.jl:215-215
-(x::AbstractIrrational) = -Float64(x)

#@ base/irrationals.jl:216-218 made 217
x::AbstractIrrational + y::AbstractIrrational = Float64(x) + Float64(y)

#@ base/irrationals.jl:216-218 made 217
x::AbstractIrrational - y::AbstractIrrational = Float64(x) - Float64(y)

#@ base/irrationals.jl:216-218 made 217
x::AbstractIrrational * y::AbstractIrrational = Float64(x) * Float64(y)

#@ base/irrationals.jl:216-218 made 217
x::AbstractIrrational / y::AbstractIrrational = Float64(x) / Float64(y)

#@ base/irrationals.jl:216-218 made 217
x::AbstractIrrational ^ y::AbstractIrrational = Float64(x) ^ Float64(y)

#@ base/irrationals.jl:219-219
*(x::Bool, y::AbstractIrrational) = ifelse(x, Float64(y), 0.0)

#@ base/irrationals.jl:221-221
^(x::AbstractIrrational, y::Integer) = float(x)^y

#@ base/irrationals.jl:223-223
round(x::Irrational, r::RoundingMode) = round(float(x), r)

#@ base/irrationals.jl:300-300
big(x::AbstractIrrational) = BigFloat(x)

#@ base/irrationals.jl:301-301
big(::Type{<:AbstractIrrational}) = BigFloat

#@ base/irrationals.jl:311-311
inv(x::AbstractIrrational) = 1/x
