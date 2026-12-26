# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0056 is one program asking for imag.
# which on the original calls selected complex.jl:87.

# base/complex.jl:13-16
struct Complex{T<:Real} <: Number
    re::T
    im::T
end

# base/complex.jl:87
imag(z::Complex) = z.im

# Calls
println(imag(Complex(0,0)))
println(imag(Complex(1,0)))
println(imag(Complex(0,1)))
println(imag(Complex(-2,3)))
println(imag(Complex(3,-4)))
