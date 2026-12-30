# A method with static parameters whose callee is given by its type (#2915): a callable struct's, a type's
# own (an outer constructor), and one of Base's functions on the program's own type.
struct A
    n::Int
end
(a::A)(x::T) where {T} = (a.n, x, T)
(a::A)(x::T, y::T) where {T<:Real} = T
println(A(1)(3))
println(A(2)("s"))
println(A(3)(1.0, 2.0))
A(x::T, y::T) where {T<:Integer} = A(x + y)
println(A(1, 2).n)
Base.getindex(a::A, i::T) where {T<:Integer} = (a.n, T)
println(A(4)[2])
module M
struct C end
(c::C)(x::T) where {T} = (x, T)
println(C()(3))
end
println(M.C()(true))
