# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0519 is one program asking for abs2.
# which on the original calls selected number.jl:239.

# base/number.jl:239
abs2(x::Real) = x*x

# Calls
println(abs2(0))
println(abs2(1))
println(abs2(-1))
println(abs2(2))
println(abs2(-7))
println(abs2(42))
println(abs2(typemin(Int)))
println(abs2(typemax(Int)))
