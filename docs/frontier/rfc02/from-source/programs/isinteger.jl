# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0511 is one program asking for isinteger.
# which on the original calls selected floatfuncs.jl:51.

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

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:44
iszero(x) = x == zero(x) # fallback method

# base/floatfuncs.jl:51
isinteger(x::AbstractFloat) = iszero(x - trunc(x)) # note: x == trunc(x) would be incorrect for x=Inf

# Calls
println(isinteger(0.0))
println(isinteger(-0.0))
println(isinteger(1.0))
println(isinteger(-1.0))
println(isinteger(0.5))
println(isinteger(-3.25))
println(isinteger(1.0e20))
println(isinteger(Inf))
println(isinteger(-Inf))
println(isinteger(NaN))
