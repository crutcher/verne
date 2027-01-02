# A call with an argument whose type is a `where` type, beside methods with a rest parameter or an open callee (#4641).
struct C{T} <: Function
    t::T
end
(c::C)(x...) = (:rest, length(x))
println(C(1)())
println(C(1)(1))
println(C(1)(1, 2, "c"))
f(c::C) = :C
f(g::Function) = :function
println(f(C(1)), " ", f(sin))
