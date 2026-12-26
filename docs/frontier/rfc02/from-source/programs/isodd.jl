# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0328 is one program asking for isodd.
# which on the original calls selected int.jl:161.

# base/number.jl:22
isinteger(x::Integer) = true

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/number.jl:44
iszero(x) = x == zero(x) # fallback method

# base/int.jl:161
isodd(n::Real) = isinteger(n) && !iszero(rem(Integer(n), 2))

# Calls
println(isodd(0))
println(isodd(1))
println(isodd(-1))
println(isodd(2))
println(isodd(-7))
println(isodd(42))
println(isodd(typemin(Int)))
println(isodd(typemax(Int)))
