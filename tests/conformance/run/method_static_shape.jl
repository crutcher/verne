# A member that the argument can't match by its shape alone is passed over, and leaves nothing behind
# (#1485): a tuple for a number, a tuple of another length, a number for a type object or a tuple, a
# closed member. That holds under a bound between the parameters, too.
a(x::Int64, y::Union{Tuple{S,S},T}) where {S,T<:Number} = T
println(a(1, true))
b(x::T, y::Union{S,Tuple{T,S}}) where {S,T} = S
println(b(1.0, (1, true, 'q')))
c(x::Union{Tuple{T},T}) where T = T
println((c((1,)), c((1, 2)), c(1)))
e(x::Union{Float64,S}, y::T, z::S) where {S,T<:S} = (S, T)
println(e(2, 2, 1))
d(x::S, y::Union{Type{T},T}) where {S,T<:S} = (S, T)
println(d(2, 2))
