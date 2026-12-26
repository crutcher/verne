# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0786 is one program asking for Base.mul12.
# which on the original calls selected twiceprecision.jl:114.

# base/floatfuncs.jl:390-398
# In Main, @assume_effects → Base.@assume_effects.
Base.@assume_effects :consistent @inline function two_mul(x::T, y::T) where T<:Union{Float16, Float32}
    if Core.Intrinsics.have_fma(T)
        xy = x*y
        return xy, fma(x, y, -xy)
    end
    xy = widen(x)*y
    Txy = T(xy)
    return Txy, T(xy-Txy)
end

# base/float.jl:482
widen(::Type{Float32}) = Float64

# base/operators.jl:960
widen(x::T) where {T} = convert(widen(T), x)

# base/essentials.jl:894
ifelse(condition::Bool, x, y) = Core.ifelse(condition, x, y)

# base/float.jl:702
isnan(x::AbstractFloat) = (x != x)::Bool

# base/float.jl:705
isfinite(x::AbstractFloat) = !(isnan(x - x)::Bool)

# base/twiceprecision.jl:114-117
function mul12(x::T, y::T) where {T<:AbstractFloat}
    (h, l) = two_mul(x, y)
    ifelse(!isfinite(h), (h, h), (h, l))
end

# Calls
println(mul12(0.0f0, 1.0f0))
println(mul12(1.0f0, 3.0f0))
println(mul12(2.0f0, 1.0f0))
println(mul12(3.5f0, 2.5f0))
println(mul12(-1.0f0, 2.0f0))
