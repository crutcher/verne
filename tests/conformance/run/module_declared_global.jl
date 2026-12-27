# `global x` in a module declares the module's own name, not Main's (#2353, #2525).
module N
global x
global Int8
Int8(s::String) = 5
f() = (global y = 2)
end
println(N.Int8("a"), " ", Int8(6), " ", isdefined(N, :x), " ", isdefined(Main, :x))
x = 1
println(x)
println(N.f(), " ", N.y, " ", isdefined(Main, :y))
