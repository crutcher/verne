# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0218 is one program asking for isreal.
# which on the original calls selected complex.jl:148.

# base/complex.jl:148
isreal(x::Real) = true

# Calls
println(isreal(0.0))
println(isreal(-0.0))
println(isreal(1.0))
println(isreal(-1.0))
println(isreal(0.5))
println(isreal(-3.25))
println(isreal(1.0e20))
println(isreal(Inf))
println(isreal(-Inf))
println(isreal(NaN))
