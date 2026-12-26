# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0461 is one program asking for muladd.
# which on the original calls selected promotion.jl:659.

# base/promotion.jl:659
muladd(x::T, y::T, z::T) where {T<:Number} = x*y+z

# Calls
println(muladd(1, 2, 3))
println(muladd(0, 0, 0))
println(muladd(-1, -2, 4))
println(muladd(-1, 0, -1))
println(muladd(1, 1, -1))
