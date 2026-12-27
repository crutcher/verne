# `a.x` runs rc1's own `getproperty` methods (#2731, #2065): the builtin stands in for runs with no
# prelude, and defers (R1507) to `base/Base_compiler.jl:52,53,56,59` from the small prelude once Base's
# source is loaded. Those methods call the primitive `getfield`, which reads a field by its name.
struct P
    a
    b::Int
end
mutable struct Q
    x::Int
end
p = P("one", 2)
println(p.a, " ", p.b)
println(getproperty(p, :b) + getfield(p, :b))
q = Q(1)
q.x += 41
println(q.x, " ", getfield(q, :x))
println(getproperty((5, 6), 2))
t = (P(1, 2), Q(3))
println(t[1].b + t[2].x)
module M
y = 7
end
println(M.y, " ", getproperty(M, :y))
println(isnothing(p.a))
f(v) = v.b * 10
println(f(P(0, 4)))
