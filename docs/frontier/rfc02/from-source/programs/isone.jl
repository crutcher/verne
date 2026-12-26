# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0513 is one program asking for isone.
# which on the original calls selected number.jl:66.

# base/number.jl:405
one(::Type{T}) where {T<:Number} = convert(T,1)

# base/number.jl:406
one(x::T) where {T<:Number} = one(T)

# base/number.jl:66
isone(x) = x == one(x) # fallback method

# Calls
println(isone(0.0))
println(isone(-0.0))
println(isone(1.0))
println(isone(-1.0))
println(isone(0.5))
println(isone(-3.25))
println(isone(1.0e20))
println(isone(Inf))
println(isone(-Inf))
println(isone(NaN))
