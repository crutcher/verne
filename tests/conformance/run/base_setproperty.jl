# `a.x = v` and `M.x = v` run rc1's own `setproperty!` methods (#2975, #2748): from the small prelude's
# `base/Base_compiler.jl:54,57,60-64,72-77`, which convert the value to the field's (or the global's)
# declared type and call the primitives `setfield!` and `setglobal!`, with `Core.get_binding_type`.
mutable struct Q
    x::Int
    y
end
q = Q(1, 2)
q.x = 2.0
q.y = "s"
println(q.x, " ", q.y, " ", typeof(q.x))
println(setproperty!(q, :x, 3), " ", q.x)
println(setfield!(q, :y, 4.5), " ", q.y)
println(setfield!(q, 1, 7), " ", q.x)
q.x += 1
println(q.x)
x::Float64 = 1.0
Main.x = 2
println(x, " ", Core.get_binding_type(Main, :x), " ", Core.get_binding_type(Main, :q))
module M
y = 1
end
M.y = 5
println(M.y, " ", Core.get_binding_type(M, :y))
println(setglobal!(M, :y, 6, :monotonic), " ", M.y)
println(isdefined(Main, :get_binding_type), " ", repr(Core.get_binding_type), " ", typeof(Core.get_binding_type))
g(a, v) = (a.x = v; a.x * 2)
println(g(q, 10))
