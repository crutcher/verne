# A call that had no method runs the one defined after it, and a better one after that (#1175).
f(x::Float64) = "float"
g(x) = try f(x) catch; "none" end
println(g(1), " ", g(1), " ", g("a"))
f(x::Int) = "int"
println(g(1), " ", g(1), " ", g("a"))
f(x) = "any"
println(g(1), " ", g("a"), " ", g(nothing))
f(x::String) = "string"
println(g(1), " ", g("a"), " ", g(nothing))
# The same for a type that is completed, and for a method with a tie that a third one settles.
mutable struct M
    a
end
h(x::Int) = "int"
k(x) = try h(x) catch; "none" end
m = M(1)
println(k(m), " ", k(m), " ", fieldtype(M, :a), " ", k(m))
h(x::M) = "M"
println(k(m), " ", fieldtype(M, :a), " ", k(M(2)))
p(a, b::Int) = 1
q() = try p(1, 1) catch; "none" end
println(q(), " ", q())
p(a::Int, b) = 2
println(q(), " ", q())
p(a::Int, b::Int) = 3
println(q(), " ", q())
