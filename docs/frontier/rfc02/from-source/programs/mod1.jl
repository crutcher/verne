# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0551 is one program asking for mod1.
# which on the original calls selected operators.jl:899.

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:44
iszero(x) = x == zero(x) # fallback method

# base/operators.jl:899
mod1(x::T, y::T) where {T<:Real} = (m = mod(x, y); iszero(m) ? y : m)

# Calls
println(mod1(-2, 5))
println(mod1(0, 1))
println(mod1(1, 1))
println(mod1(6, -4))
println(mod1(7, 3))
println(mod1(36, 24))
println(mod1(-8, -3))
