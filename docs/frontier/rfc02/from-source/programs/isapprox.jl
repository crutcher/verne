# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0222 is one program asking for isapprox.
# which on the original calls selected floatfuncs.jl:230.

# base/complex.jl:88
real(x::Real) = x

# base/complex.jl:121
real(::Type{T}) where {T<:Real} = T

# base/float.jl:963-984
# In Main, bitcast → Core.Intrinsics.bitcast.
@eval begin
    typemin(::Type{Float16}) = $(Core.Intrinsics.bitcast(Float16, 0xfc00))
    typemax(::Type{Float16}) = $(Inf16)
    typemin(::Type{Float32}) = $(-Inf32)
    typemax(::Type{Float32}) = $(Inf32)
    typemin(::Type{Float64}) = $(-Inf64)
    typemax(::Type{Float64}) = $(Inf64)
    typemin(x::T) where {T<:Real} = typemin(T)
    typemax(x::T) where {T<:Real} = typemax(T)

    floatmin(::Type{Float16}) = $(Core.Intrinsics.bitcast(Float16, 0x0400))
    floatmin(::Type{Float32}) = $(Core.Intrinsics.bitcast(Float32, 0x00800000))
    floatmin(::Type{Float64}) = $(Core.Intrinsics.bitcast(Float64, 0x0010000000000000))
    floatmax(::Type{Float16}) = $(Core.Intrinsics.bitcast(Float16, 0x7bff))
    floatmax(::Type{Float32}) = $(Core.Intrinsics.bitcast(Float32, 0x7f7fffff))
    floatmax(::Type{Float64}) = $(Core.Intrinsics.bitcast(Float64, 0x7fefffffffffffff))

    eps(::Type{Float16}) = $(Core.Intrinsics.bitcast(Float16, 0x1400))
    eps(::Type{Float32}) = $(Core.Intrinsics.bitcast(Float32, 0x34000000))
    eps(::Type{Float64}) = $(Core.Intrinsics.bitcast(Float64, 0x3cb0000000000000))
    eps() = eps(Float64)
end

# base/float.jl:3
const IEEEFloat = Union{Float16, Float32, Float64}

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/math.jl:649-652
# In Main, sqrt_llvm → Core.Intrinsics.sqrt_llvm.
@inline function sqrt(x::IEEEFloat)
    x < zero(x) && throw_complex_domainerror(:sqrt, x)
    Core.Intrinsics.sqrt_llvm(x)
end

# base/floatfuncs.jl:326
rtoldefault(::Type{T}) where {T<:AbstractFloat} = sqrt(eps(T))

# base/floatfuncs.jl:335-338
function rtoldefault(x::Union{T,Type{T}}, y::Union{S,Type{S}}, atol::Number) where {T<:Number,S<:Number}
    rtol = max(rtoldefault(real(T)),rtoldefault(real(S)))
    return atol > zero(atol) ? zero(rtol) : rtol
end

# base/float.jl:702
isnan(x::AbstractFloat) = (x != x)::Bool

# base/float.jl:705
isfinite(x::AbstractFloat) = !(isnan(x - x)::Bool)

# base/float.jl:692
# In Main, abs_float → Core.Intrinsics.abs_float.
abs(x::IEEEFloat) = Core.Intrinsics.abs_float(x)

# base/promotion.jl:441
promote(x::T, y::T, zs::T...) where {T} = (x, y, zs...)

# base/floatfuncs.jl:230-237
function isapprox(x::Number, y::Number;
                  atol::Number=zero(real(x)), rtol::Real=rtoldefault(x,y,atol),
                  nans::Bool=false, norm::Function=abs)
    x′, y′ = promote(x, y) # to avoid integer overflow
    x == y ||
        (isfinite(x) && isfinite(y) && norm(x-y) <= max(atol, rtol*max(norm(x′), norm(y′)))) ||
         (nans && isnan(x) && isnan(y))
end

# Calls
println(isapprox(1.0, 1.0))
println(isapprox(0.0, -0.0))
println(isapprox(3.0, 2.0))
println(isapprox(0.5, 0.5000000001))
println(isapprox(Inf, Inf))
println(isapprox(NaN, NaN))
