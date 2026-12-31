# A type inside a tuple: `typeof` names its kind (`DataType`), and `isa` and dispatch still see which type it is.
abstract type A end
struct B <: A end
t = (B,)
println(typeof(t))
println(t isa Tuple{DataType}, " ", t isa Tuple{Type}, " ", t isa Tuple{Type{B}}, " ", t isa Tuple{Type{A}})
println(typeof(t) <: Tuple{DataType}, " ", typeof(t) <: Tuple{Type}, " ", typeof(t) <: Tuple{Type{B}})
u = ((Union{},),)
println(typeof(u))
println(u isa Tuple{Tuple{Type}}, " ", u isa Tuple{Tuple{Type{Union{}}}}, " ", u isa Tuple{Tuple{DataType}})
v = (Union{Int,Nothing}, Tuple{Int})
println(typeof(v))
println(v isa Tuple{Type,Type}, " ", v isa Tuple{DataType,DataType}, " ", v isa Tuple{Type,DataType})
f(x::Tuple{DataType}) = "a DataType"
f(x::Tuple{Tuple{Type}}) = "a type in a tuple"
f(x::Tuple) = "a tuple"
f(x) = "no tuple"
println(f(t), ", ", f(u), ", ", f(v), ", ", f(B), ", ", f((:a,)), ", ", f(((:a,),)))
