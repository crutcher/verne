# `new` given fewer values than fields leaves the rest unset (#3214): `isdefined`, `#undef`, `===`.
mutable struct N
    x::Any
    y::String
    N() = new()
    N(a) = new(a)
end
n = N()
println(isdefined(n, :x), " ", isdefined(n, :y), " ", isdefined(n, 1), " ", isdefined(n, 3), " ", isdefined(n, :w))
println(n)
m = N(5)
println(m, " ", isdefined(m, :x), " ", m.x)
n.y = "set"
println(n, " ", isdefined(n, :y), " ", isdefined(n, 2))
struct S
    a::Int
    b::Any
    c::Symbol
    S(a) = new(a)
    S(a, b) = new(a, b)
end
s = S(1)
println(s)
println(isdefined(s, :a), " ", isdefined(s, :b), " ", isdefined(s, :c))
println(S(1) === S(1), " ", S(1) === S(1, 2), " ", S(1, 2) === S(1, 2))
println((S(2), 3))
ok = try
    s.b
    false
catch
    true
end
println(ok)
ok = try
    getfield(n, :x)
    false
catch
    true
end
println(ok)
