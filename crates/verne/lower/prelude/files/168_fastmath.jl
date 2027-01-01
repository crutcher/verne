# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/fastmath.jl:305-305 signature
pow_fast(x::Float32, y::Int32) = Core._unheld_body()

#@ base/fastmath.jl:306-306 signature
pow_fast(x::Float64, y::Int32) = Core._unheld_body()

#@ base/fastmath.jl:307-307
pow_fast(x::FloatTypes, ::Val{p}) where {p} = pow_fast(x, p) # inlines already via llvm.powi

#@ base/fastmath.jl:308-308
@inline pow_fast(x, v::Val) = Base.literal_pow(^, x, v)

#@ base/fastmath.jl:310-310
sqrt_fast(x::FloatTypes) = sqrt_llvm_fast(x)

#@ base/fastmath.jl:311-311
sincos_fast(v::FloatTypes) = sincos(v)

#@ base/fastmath.jl:313-316
@inline function sincos_fast(v::Float16)
    s, c = sincos_fast(Float32(v))
    return Float16(s), Float16(c)
end

#@ base/fastmath.jl:317-317
sincos_fast(v::AbstractFloat) = (sin_fast(v), cos_fast(v))

#@ base/fastmath.jl:318-318
sincos_fast(v::Real) = sincos_fast(float(v)::AbstractFloat)

#@ base/fastmath.jl:319-319
sincos_fast(v) = (sin_fast(v), cos_fast(v))

#@ base/fastmath.jl:322-324
function rem_fast(x::T, y::T) where {T<:FloatTypes}
    return @fastmath copysign(Base.rem_internal(abs(x), abs(y)), x)
end

#@ base/fastmath.jl:371-379 made 377 in FastMath
acos_fast(x) = acos(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
acosh_fast(x) = acosh(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
angle_fast(x) = angle(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
asin_fast(x) = asin(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
asinh_fast(x) = asinh(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
atan_fast(x) = atan(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
atanh_fast(x) = atanh(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
cbrt_fast(x) = cbrt(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
cis_fast(x) = cis(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
cos_fast(x) = cos(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
cosh_fast(x) = cosh(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
expm1_fast(x) = expm1(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
log10_fast(x) = log10(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
log1p_fast(x) = log1p(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
log2_fast(x) = log2(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
log_fast(x) = log(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
sin_fast(x) = sin(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
sinh_fast(x) = sinh(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
sqrt_fast(x) = sqrt(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
tan_fast(x) = tan(x)

#@ base/fastmath.jl:371-379 made 377 in FastMath
tanh_fast(x) = tanh(x)

#@ base/fastmath.jl:381-395 made 385 in FastMath
pow_fast(x, y) = x ^ y

#@ base/fastmath.jl:381-395 made 387 in FastMath
pow_fast(x::Number, y::Number) = pow_fast(promote(x, y)...)

#@ base/fastmath.jl:381-395 made 389 in FastMath
(pow_fast(x::T, y::T) where T <: Number) = x ^ y

#@ base/fastmath.jl:381-395 made 393 in FastMath
pow_fast(x::Number, y::Integer) = x ^ y

#@ base/fastmath.jl:381-395 made 385 in FastMath
atan_fast(x, y) = atan(x, y)

#@ base/fastmath.jl:381-395 made 387 in FastMath
atan_fast(x::Number, y::Number) = atan_fast(promote(x, y)...)

#@ base/fastmath.jl:381-395 made 389 in FastMath
(atan_fast(x::T, y::T) where T <: Number) = atan(x, y)

#@ base/fastmath.jl:381-395 made 385 in FastMath
hypot_fast(x, y) = hypot(x, y)

#@ base/fastmath.jl:381-395 made 387 in FastMath
hypot_fast(x::Number, y::Number) = hypot_fast(promote(x, y)...)

#@ base/fastmath.jl:381-395 made 389 in FastMath
(hypot_fast(x::T, y::T) where T <: Number) = hypot(x, y)

#@ base/fastmath.jl:381-395 made 385 in FastMath
log_fast(x, y) = log(x, y)

#@ base/fastmath.jl:381-395 made 387 in FastMath
log_fast(x::Number, y::Number) = log_fast(promote(x, y)...)

#@ base/fastmath.jl:381-395 made 389 in FastMath
(log_fast(x::T, y::T) where T <: Number) = log(x, y)

#@ base/fastmath.jl:399-399
maximum_fast(a; kw...) = Base.reduce(max_fast, a; kw...)

#@ base/fastmath.jl:400-400
minimum_fast(a; kw...) = Base.reduce(min_fast, a; kw...)

#@ base/fastmath.jl:402-402
maximum_fast(f, a; kw...) = Base.mapreduce(f, max_fast, a; kw...)

#@ base/fastmath.jl:403-403
minimum_fast(f, a; kw...) = Base.mapreduce(f, min_fast, a; kw...)

#@ base/fastmath.jl:405-406
Base.reducedim_init(f, ::typeof(max_fast), A::AbstractArray, region) =
    Base.reducedim_init(f, max, A::AbstractArray, region)

#@ base/fastmath.jl:407-408
Base.reducedim_init(f, ::typeof(min_fast), A::AbstractArray, region) =
    Base.reducedim_init(f, min, A::AbstractArray, region)

#@ base/fastmath.jl:410-411
maximum!_fast(r::AbstractArray, A::AbstractArray; kw...) =
    maximum!_fast(identity, r, A; kw...)

#@ base/fastmath.jl:412-413
minimum!_fast(r::AbstractArray, A::AbstractArray; kw...) =
    minimum!_fast(identity, r, A; kw...)

#@ base/fastmath.jl:415-416
maximum!_fast(f::Function, r::AbstractArray, A::AbstractArray; init::Bool=true) =
    Base.mapreducedim!(f, max_fast, Base.initarray!(r, f, max, init, A), A)

#@ base/fastmath.jl:417-418
minimum!_fast(f::Function, r::AbstractArray, A::AbstractArray; init::Bool=true) =
    Base.mapreducedim!(f, min_fast, Base.initarray!(r, f, min, init, A), A)
