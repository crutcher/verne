# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0057 is one program asking for reim.
# which on the original calls selected complex.jl:102.

# base/complex.jl:13-16
struct Complex{T<:Real} <: Number
    re::T
    im::T
end

# base/complex.jl:72
real(z::Complex) = z.re

# base/complex.jl:87
imag(z::Complex) = z.im

# base/complex.jl:102
reim(z) = (real(z), imag(z))

# Calls
println(reim(Complex(0,0)))
println(reim(Complex(1,0)))
println(reim(Complex(0,1)))
println(reim(Complex(-2,3)))
println(reim(Complex(3,-4)))
