# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0365 is one program asking for isqrt.
# which on the original calls selected intfuncs.jl:1295.

# base/float.jl:367
float(x) = AbstractFloat(x)

# base/math.jl:1342-1352
for f in (:sin, :cos, :tan, :asin, :atan, :acos,
          :sinh, :cosh, :tanh, :asinh, :acosh, :atanh,
          :exp, :exp2, :exp10, :expm1, :log, :log2, :log10, :log1p,
          :exponent, :sqrt, :cbrt, :sinpi, :cospi, :sincospi, :tanpi)
    @eval function ($f)(x::Real)
        xf = float(x)
        xf isa typeof(x) && throw(MethodError($f, (x,)))
        return ($f)(xf)
    end
    @eval $(f)(::Missing) = $(f === :sincospi ? :(missing, missing) : (:missing))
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

# base/rounding.jl:48
struct RoundingMode{T} end

# base/rounding.jl:63
const RoundToZero = RoundingMode{:ToZero}()

# base/rounding.jl:70
const RoundUp = RoundingMode{:Up}()

# base/rounding.jl:77
const RoundDown = RoundingMode{:Down}()

# base/float.jl:458
# In Main, trunc_llvm → Core.Intrinsics.trunc_llvm.
round(x::IEEEFloat, ::RoundingMode{:ToZero})  = Core.Intrinsics.trunc_llvm(x)

# base/rounding.jl:480
trunc(x; kws...) = round(x, RoundToZero; kws...)

# base/intfuncs.jl:1295-1302
function isqrt(x::Union{Int64,UInt64,Int128,UInt128})
    x==0 && return x
    s = oftype(x, trunc(sqrt(x)))
    # fix with a Newton iteration, since conversion to float discards
    # too many bits.
    s = (s + div(x,s)) >> 1
    s*s > x ? s-1 : s
end

# Calls
println(isqrt(0))
println(isqrt(1))
println(isqrt(2))
println(isqrt(3))
println(isqrt(4))
println(isqrt(17))
println(isqrt(81))
println(isqrt(1024))
