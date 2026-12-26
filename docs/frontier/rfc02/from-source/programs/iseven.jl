# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0251 is one program asking for iseven.
# which on the original calls selected int.jl:181.

# base/number.jl:22
isinteger(x::Integer) = true

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:44
iszero(x) = x == zero(x) # fallback method

# base/int.jl:181
iseven(n::Real) = isinteger(n) && iszero(rem(Integer(n), 2))

# Calls
println(iseven(0))
println(iseven(1))
println(iseven(-1))
println(iseven(2))
println(iseven(-7))
println(iseven(42))
println(iseven(typemin(Int)))
println(iseven(typemax(Int)))
