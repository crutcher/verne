# A struct defined again as another kind of type: mutable, under another supertype, with other fields. The name holds
# a new type each time. Instances made before keep the old one, its supertype, its fields and its methods.
abstract type A end
struct S <: A
    x::Int
end
a = S(1)
f(v::S) = ("old", v.x)
g(v::A) = "under A"
g(v) = "not under A"
mutable struct S
    x::Int
end
b = S(2)
println(a isa S, " ", b isa S, " ", a isa A, " ", b isa A)
println(f(a), " ", g(a), " ", g(b))
f(v::S) = ("new", v.x)
println(f(a), " ", f(b))
struct S
    x::Int
    y::Int
end
f(v::S) = ("two fields", v.x, v.y)
println(f(a), " ", f(b), " ", f(S(3, 4)))
b.x = 5
println(f(b))
# Its supertype defined again: the struct keeps the old one.
abstract type A <: Integer end
println(a isa A, " ", a isa Integer, " ", g(a))
