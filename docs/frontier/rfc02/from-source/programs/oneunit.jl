# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0526 is one program asking for oneunit.
# which on the original calls selected number.jl:430.

# base/number.jl:405
one(::Type{T}) where {T<:Number} = convert(T,1)

# base/number.jl:406
one(x::T) where {T<:Number} = one(T)

# base/number.jl:430
oneunit(x::T) where {T} = T(one(x))

# Calls
println(oneunit(0.0))
println(oneunit(-0.0))
println(oneunit(1.0))
println(oneunit(-1.0))
println(oneunit(0.5))
println(oneunit(-3.25))
println(oneunit(1.0e20))
