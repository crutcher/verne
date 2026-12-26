# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0444 is one program asking for sqrt.
# which on the original calls selected math.jl:1346.

# base/float.jl:367
float(x) = AbstractFloat(x)

# base/float.jl:3
const IEEEFloat = Union{Float16, Float32, Float64}

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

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

# base/math.jl:649-652
# In Main, sqrt_llvm → Core.Intrinsics.sqrt_llvm.
@inline function sqrt(x::IEEEFloat)
    x < zero(x) && throw_complex_domainerror(:sqrt, x)
    Core.Intrinsics.sqrt_llvm(x)
end

# Calls
println(sqrt(0))
println(sqrt(1))
println(sqrt(2))
println(sqrt(3))
println(sqrt(4))
println(sqrt(17))
println(sqrt(81))
println(sqrt(1024))
