# Base's `!(f::Function) = (!) ∘ f`: `!f` of a program's own function type is a function (#4641).
struct F <: Function
    x::Int
end
struct G{T} <: Function
    x::T
end
(f::F)(y) = f.x < y
(g::G)(y) = y == g.x
println((!F(1)) isa Function)
println((!G(1)) isa Function)
println((!F(1))(0), " ", (!F(1))(2))
println((!G("a"))("a"), " ", (!G("a"))("b"))
println(!!F(1) === F(1))
println(!F(1))
println(typeof(!G(1)))
