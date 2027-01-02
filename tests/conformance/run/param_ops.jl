# `+`, `==` and others of Base on a struct with parameters (#1237).
struct C{T<:Real} <: Number
    re::T
    im::T
end
Base.:+(z::C, w::C) = C(z.re + w.re, z.im + w.im)
Base.:*(z::C, w::C) = C(z.re * w.re - z.im * w.im, z.re * w.im + z.im * w.re)
Base.:(==)(z::C, w::C) = (z.re == w.re) & (z.im == w.im)
x = C(1, 2) * C(3, 4) + C(1, 1)
println(x.re, " ", x.im, " ", x == C(-4, 11))
