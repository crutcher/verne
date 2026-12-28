# A call whose argument is an instance, beside a method over `Type{X{T}} where T` at that place (#3234):
# an instance is no type object, so dispatch refutes that method and runs the other (#1236; R1580 before).
h(::Type{Vector{T}}) where T = 1
h(x::Int) = 2
println(h(3))
k(::Type{Vector{T}}, y) where T = 1
k(x::Int, y) = 4
println(k(3, 5))
