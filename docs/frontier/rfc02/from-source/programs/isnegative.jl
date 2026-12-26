# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0517 is one program asking for isnegative.
# which on the original calls selected number.jl:187.

# base/number.jl:187
isnegative(x::Real) = x < 0

# Calls
println(isnegative(0.0))
println(isnegative(-0.0))
println(isnegative(1.0))
println(isnegative(-1.0))
println(isnegative(0.5))
println(isnegative(-3.25))
println(isnegative(1.0e20))
println(isnegative(Inf))
println(isnegative(-Inf))
println(isnegative(NaN))
