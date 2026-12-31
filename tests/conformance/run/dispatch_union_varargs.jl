# Methods with a `Vararg` whose element is a union or an abstract type, beside fixed ones.
abstract type A end
struct B <: A end
struct C <: A end
f(x::Union{C,B}, ys::A...) = 1
f(x, y::B) = 2
println(f(B()), " ", f(1, B()), " ", f(B(), C()))
g(x::Union{Int,A}, ys::Union{A,Int}...) = 1
g(x::Union{Int,A}, y::B, zs::A...) = 2
println(g(B(), B(), B()), " ", g(1), " ", g(1, 2), " ", g(1, B(), 2), " ", g(1, B()))
h(x::B, y::B, zs::A...) = 1
h(x, ys...) = 2
println(h(B(), C()), " ", h(B(), B()), " ", h(B(), B(), C(), B()), " ", h(B(), B(), 1), " ", h(B()))
p(xs::Union{Int,Bool}...) = 1
p(xs::Int...) = 2
p(x::Bool, xs::Int...) = 3
println(p(1, 2), " ", p(1, true), " ", p(true, 1), " ", p(true), " ", p(1))
q(xs::A...) = length(xs)
q(xs::B...) = -length(xs)
println(q(B(), B()), " ", q(B(), C()), " ", q(C()))
