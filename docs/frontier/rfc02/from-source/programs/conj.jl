# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0054 is one program asking for conj.
# which on the original calls selected complex.jl:280.

# base/complex.jl:13-16
struct Complex{T<:Real} <: Number
    re::T
    im::T
end

# base/complex.jl:72
real(z::Complex) = z.re

# base/complex.jl:87
imag(z::Complex) = z.im

# base/complex.jl:280
conj(z::Complex) = Complex(real(z),-imag(z))

# Calls
v0 = conj(Complex(0,0))
println((v0.re, v0.im))
v1 = conj(Complex(1,0))
println((v1.re, v1.im))
v2 = conj(Complex(0,1))
println((v2.re, v2.im))
v3 = conj(Complex(-2,3))
println((v3.re, v3.im))
v4 = conj(Complex(3,-4))
println((v4.re, v4.im))
