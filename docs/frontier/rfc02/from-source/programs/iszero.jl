# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0512 is one program asking for iszero.
# which on the original calls selected number.jl:44.

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:44
iszero(x) = x == zero(x) # fallback method

# Calls
println(iszero(0.0))
println(iszero(-0.0))
println(iszero(1.0))
println(iszero(-1.0))
println(iszero(0.5))
println(iszero(-3.25))
println(iszero(1.0e20))
println(iszero(Inf))
println(iszero(-Inf))
println(iszero(NaN))
