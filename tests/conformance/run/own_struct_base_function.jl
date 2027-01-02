# A program's own type may have the name of a function of Base: its constructor isn't that function, so a method
# that Base has and Verne doesn't says nothing of the call (#4545).
struct something; a::Int; end
struct intersect; a::Int; b; end
struct Float16; x::Int; end
abstract type vcat end
println(something(3).a)
println(intersect(3, 4).b)
println(Float16(3).x, " ", Float16(3) == Float16(3))
something(a, b) = something(a + b)
println(something(3, 4).a)
vcat(x) = 2x
println(vcat(3))
struct union; end
(::union)(x) = 2x
println(union()(3))
