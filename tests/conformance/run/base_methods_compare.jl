# Methods a program adds to Base's comparison, arithmetic and `ncodeunits` (#2082), each argument of a
# type the program declares, under `Any` or under one of Base's abstract types, called through Base's
# function: the program's method is the most specific one, so it is the one that runs.
struct T
    x::Int
end
Base.isless(a::T, b::T) = a.x < b.x
println(isless(T(1), T(2)))
println(isless(T(2), T(1)))
println(Base.isless(T(3), T(3)))

struct R <: Real
    val::Int
end
Base.:<(x::R, y::R) = x.val < y.val
Base.:<=(x::R, y::R) = x.val <= y.val
Base.:+(x::R, y::R) = R(x.val + y.val)
Base.:-(x::R, y::R) = R(x.val - y.val)
Base.:-(x::R) = R(-x.val)
function Base.:*(x::R, y::R)
    R(x.val * y.val)
end
println(R(1) < R(2))
println(R(2) <= R(2))
println((R(1) + R(2)).val)
println((R(5) - R(2)).val)
println((-R(4)).val)
println((R(3) * R(4)).val)
println(3 < 4, " ", 2 + 2)

abstract type Shape end
struct Sq <: Shape
    s::Int
end
struct Ci <: Shape
    r::Int
end
Base.isless(a::Shape, b::Shape) = area(a) < area(b)
area(a::Sq) = a.s * a.s
area(a::Ci) = 3 * a.r * a.r
println(isless(Sq(2), Ci(1)))
println(isless(Ci(1), Sq(2)))

struct S <: AbstractString end
Base.ncodeunits(::S) = 12345
println(ncodeunits(S()))
println(ncodeunits("abc"))
