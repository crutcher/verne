# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0552 is one program asking for cldmod1.
# which on the original calls selected operators.jl:928.

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:44
iszero(x) = x == zero(x) # fallback method

# base/operators.jl:899
mod1(x::T, y::T) where {T<:Real} = (m = mod(x, y); iszero(m) ? y : m)

# base/operators.jl:928
cldmod1(x, y) = (cld(x, y), mod1(x, y))

# Calls
println(cldmod1(-2, 5))
println(cldmod1(0, 1))
println(cldmod1(1, 1))
println(cldmod1(6, -4))
println(cldmod1(7, 3))
println(cldmod1(36, 24))
println(cldmod1(-8, -3))
