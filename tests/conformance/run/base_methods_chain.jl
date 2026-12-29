# A program's `isless` or `<` reached through Base's own generic comparisons (#2082): rc1's `<(x, y)` is
# `isless(x, y)`, `>(x, y)` is `y < x`, `<=(x, y)` is `(x < y) | (x == y)` and `>=(x, y)` is `y <= x`,
# Julia source from the small prelude, run on the program's types under `Any`.
struct T
    x::Int
end
Base.isless(a::T, b::T) = a.x < b.x
println(T(1) < T(2), " ", T(2) < T(1))
println(T(1) > T(2), " ", T(2) > T(1))
println(T(1) <= T(1), " ", T(2) <= T(1))
println(T(1) >= T(2), " ", T(2) >= T(2))

struct W
    t::Type
end
Base.:<(x::W, y::W) = (x.t <: y.t) & (x.t != y.t)
println(W(Int) < W(Integer), " ", W(Int) <= W(Int), " ", W(Integer) > W(Int), " ", W(Int) >= W(Integer))

abstract type Shape end
struct Sq <: Shape
    s::Int
end
struct Ci <: Shape
    r::Int
end
area(a::Sq) = a.s * a.s
area(a::Ci) = 3 * a.r * a.r
Base.isless(a::Shape, b::Shape) = area(a) < area(b)
println(Sq(2) < Ci(1), " ", Ci(1) >= Sq(2), " ", Sq(1) > Sq(1))
println(1 < 2, " ", 2.5 >= 3)
