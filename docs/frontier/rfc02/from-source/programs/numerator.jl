# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0602 is one program asking for numerator.
# which on the original calls selected rational.jl:360.

# base/complex.jl:13-16
struct Complex{T<:Real} <: Number
    re::T
    im::T
end

# base/rational.jl:360
numerator(x::Union{Integer,Complex{<:Integer}}) = x

# Calls
println(numerator(0))
println(numerator(1))
println(numerator(-1))
println(numerator(2))
println(numerator(-7))
println(numerator(42))
println(numerator(typemin(Int)))
println(numerator(typemax(Int)))
