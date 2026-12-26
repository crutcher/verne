# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0369 is one program asking for trunc.
# which on the original calls selected rounding.jl:480.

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

# Calls
println(trunc(0.0))
println(trunc(-0.0))
println(trunc(1.0))
println(trunc(-1.0))
println(trunc(0.5))
println(trunc(-3.25))
println(trunc(1.0e20))
