# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0295 is one program asking for isnan.
# which on the original calls selected float.jl:702.

# base/float.jl:702
isnan(x::AbstractFloat) = (x != x)::Bool

# Calls
println(isnan(0.0))
println(isnan(-0.0))
println(isnan(1.0))
println(isnan(-1.0))
println(isnan(0.5))
println(isnan(-3.25))
println(isnan(1.0e20))
println(isnan(Inf))
println(isnan(-Inf))
println(isnan(NaN))
