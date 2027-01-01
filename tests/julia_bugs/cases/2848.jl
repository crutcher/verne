A = Tuple{T,S} where {T<:Union{Int,Float64}, S<:T}
B = Tuple{T,T} where T<:Real
v = (1, 2.0)
println((v isa A, v isa B))
println(A <: B)
