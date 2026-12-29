# A parameter outside its bound (#1702): Julia's `TypeError`, naming the struct, the parameter and its
# bound.
struct P{T<:Number}
    x::T
end
println(P{Int})
println(P{String})
