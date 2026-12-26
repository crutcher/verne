# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0604 is one program asking for denominator.
# which on the original calls selected rational.jl:383.

# base/complex.jl:13-16
struct Complex{T<:Real} <: Number
    re::T
    im::T
end

# base/number.jl:405
one(::Type{T}) where {T<:Number} = convert(T,1)

# base/number.jl:406
one(x::T) where {T<:Number} = one(T)

# base/rational.jl:383
denominator(x::Union{Integer,Complex{<:Integer}}) = one(x)

# Calls
println(denominator(0))
println(denominator(1))
println(denominator(-1))
println(denominator(2))
println(denominator(-7))
println(denominator(42))
println(denominator(typemin(Int)))
println(denominator(typemax(Int)))
