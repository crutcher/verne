# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0524 is one program asking for zero.
# which on the original calls selected number.jl:363.

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# Calls
println(zero(0))
println(zero(1))
println(zero(-1))
println(zero(2))
println(zero(-7))
println(zero(42))
println(zero(typemin(Int)))
println(zero(typemax(Int)))
