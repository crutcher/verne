# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0532 is one program asking for Base.isgreater.
# which on the original calls selected operators.jl:280.

# base/float.jl:702
isnan(x::AbstractFloat) = (x != x)::Bool

# base/operators.jl:294-295
isunordered(_) = false
isunordered(x::AbstractFloat) = isnan(x)

# base/int.jl:183
signbit(x::Integer) = x < 0

# base/operators.jl:226-227
isless(x::Real,          y::AbstractFloat) = (!isnan(x) & (isnan(y) | signless(x, y))) | (x < y)
isless(x::AbstractFloat, y::Real         ) = (!isnan(x) & (isnan(y) | signless(x, y))) | (x < y)

# base/operators.jl:184
signless(x, y) = signbit(x)::Bool & !signbit(y)::Bool

# base/floatfuncs.jl:15
# In Main, bitcast → Core.Intrinsics.bitcast.
signbit(x::Float64) = signbit(Core.Intrinsics.bitcast(Int64, x))

# base/float.jl:703
isnan(x::Number) = false

# base/operators.jl:280
isgreater(x, y) = isunordered(x) || isunordered(y) ? isless(x, y) : isless(y, x)

# Calls
println(isgreater(1, 0.0))
println(isgreater(2, 2.0))
println(isgreater(0, -0.0))
println(isgreater(-1, 0.5))
println(isgreater(1, NaN))
println(isgreater(3, Inf))
