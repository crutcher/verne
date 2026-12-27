# Named tuple literals (#2044), as rc1's JuliaLowering expands them: `Core.apply_type(Core.NamedTuple,
# Core.tuple(:a, :b))` called on `Core.tuple(1, 2)`; a name is `x = x`, a property `a.x` is `x = a.x`.
t = (a = 1, b = 2.5)
println(t)
println(t.a + t.b)
println(typeof(t))
x = 3
println((; x, y = x + 1))
s = (c = :q,)
println((; s.c))
println((a = (b = 1, c = 2),))
println((a = 1, b = 2) == (a = 1, b = 2))
function f(v)
    w = v + 1
    (; v, w)
end
println(f(4))
