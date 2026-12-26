# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0522 is one program asking for inv.
# which on the original calls selected int.jl:100.

# base/number.jl:405
one(::Type{T}) where {T<:Number} = convert(T,1)

# base/number.jl:406
one(x::T) where {T<:Number} = one(T)

# base/float.jl:367
float(x) = AbstractFloat(x)

# base/int.jl:100
inv(x::Integer) = float(one(x)) / float(x)

# Calls
println(inv(0))
println(inv(1))
println(inv(-1))
println(inv(2))
println(inv(-7))
println(inv(42))
println(inv(typemin(Int)))
println(inv(typemax(Int)))
