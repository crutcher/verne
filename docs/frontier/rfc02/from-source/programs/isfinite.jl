# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0514 is one program asking for isfinite.
# which on the original calls selected float.jl:707.

# base/float.jl:707
isfinite(x::Integer) = true

# Calls
println(isfinite(0))
println(isfinite(1))
println(isfinite(-1))
println(isfinite(2))
println(isfinite(-7))
println(isfinite(42))
println(isfinite(typemin(Int)))
println(isfinite(typemax(Int)))
