# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0525 is one program asking for one.
# which on the original calls selected number.jl:406.

# base/number.jl:405
one(::Type{T}) where {T<:Number} = convert(T,1)

# base/number.jl:406
one(x::T) where {T<:Number} = one(T)

# Calls
println(one(0.0))
println(one(-0.0))
println(one(1.0))
println(one(-1.0))
println(one(0.5))
println(one(-3.25))
println(one(1.0e20))
