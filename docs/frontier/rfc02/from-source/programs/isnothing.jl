# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0711 is one program asking for isnothing.
# which on the original calls selected some.jl:67.

# base/some.jl:67
isnothing(x) = x === nothing

# Calls
println(isnothing(nothing))
println(isnothing(0))
println(isnothing(-1))
println(isnothing(1))
println(isnothing(3))
println(isnothing(typemax(Int)))
