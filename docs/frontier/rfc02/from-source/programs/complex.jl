# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0218 is one program asking for complex.
# which on the original calls selected complex.jl:169.

# base/complex.jl:13-16
struct Complex{T<:Real} <: Number
    re::T
    im::T
end

# base/essentials.jl:718
oftype(x, y) = y isa typeof(x) ? y : convert(typeof(x), y)::typeof(x)

# base/number.jl:363
zero(x::Number) = oftype(x,0)

# base/complex.jl:18
Complex(x::Real) = Complex(x, zero(x))

# base/complex.jl:169
complex(x::Real) = Complex(x)

# Calls
v0 = complex(0)
println((v0.re, v0.im))
v1 = complex(1)
println((v1.re, v1.im))
v2 = complex(-1)
println((v2.re, v2.im))
v3 = complex(2)
println((v3.re, v3.im))
v4 = complex(-7)
println((v4.re, v4.im))
v5 = complex(42)
println((v5.re, v5.im))
v6 = complex(typemin(Int))
println((v6.re, v6.im))
v7 = complex(typemax(Int))
println((v7.re, v7.im))
