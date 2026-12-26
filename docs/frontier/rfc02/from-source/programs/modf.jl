# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0458 is one program asking for modf.
# which on the original calls selected math.jl:1185.

# base/rounding.jl:48
struct RoundingMode{T} end

# base/rounding.jl:63
const RoundToZero = RoundingMode{:ToZero}()

# base/rounding.jl:70
const RoundUp = RoundingMode{:Up}()

# base/rounding.jl:77
const RoundDown = RoundingMode{:Down}()

# base/float.jl:3
const IEEEFloat = Union{Float16, Float32, Float64}

# base/float.jl:458
# In Main, trunc_llvm → Core.Intrinsics.trunc_llvm.
round(x::IEEEFloat, ::RoundingMode{:ToZero})  = Core.Intrinsics.trunc_llvm(x)

# base/rounding.jl:480
trunc(x; kws...) = round(x, RoundToZero; kws...)

# base/float.jl:692
# In Main, abs_float → Core.Intrinsics.abs_float.
abs(x::IEEEFloat) = Core.Intrinsics.abs_float(x)

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/float.jl:717
isinf(x::IEEEFloat) = abs(x) === oftype(x, Inf)

# base/number.jl:364
zero(::Type{T}) where {T<:Number} = convert(T,0)

# base/floatfuncs.jl:5
# In Main, copysign_float → Core.Intrinsics.copysign_float.
copysign(x::Float64, y::Float64) = Core.Intrinsics.copysign_float(x, y)

# base/math.jl:1185-1190
function modf(x::T) where T<:IEEEFloat
    isinf(x) && return (copysign(zero(T), x), x)
    ix = trunc(x)
    rx = copysign(x - ix, x)
    return (rx, ix)
end

# Calls
println(modf(0.0))
println(modf(-0.0))
println(modf(1.0))
println(modf(-1.0))
println(modf(0.5))
println(modf(-3.25))
println(modf(1.0e20))
