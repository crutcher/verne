# A struct whose parameter has a bound (#1237).
struct C{T<:Real}
    re::T
    im::T
end
a = C(1, 2)
println(a.re, " ", a.im)
add(x::C, y::C) = C(x.re + y.re, x.im + y.im)
b = add(a, C(3, 4))
println(b.re, " ", b.im)
println(C(1.5, 2.5).re)
