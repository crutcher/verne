# A global with no declared type is one of type `Any` (#3728): `global x::Any` over it changes nothing, with a
# value or before the first one, and it goes on taking any value.
x = 1
global x::Any
println(x, " ", Core.get_binding_type(Main, :x))
x = "s"
println(x)
global x::Union{Any,Int}
println(x, " ", isconst(Main, :x))
f() = (global y = 2)
global y::Any
println(isdefined(Main, :y))
Main.y = :z
global y::Any
println(y, " ", f(), " ", y)
global z
global z::Any
println(isdefined(Main, :z), " ", Core.get_binding_type(Main, :z))
z = nothing
println(z)
