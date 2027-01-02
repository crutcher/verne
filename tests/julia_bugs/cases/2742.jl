A = Type{Type{T}} where T
B = Type{Type{Union{T,T}}} where T
C = Type{Type{Union{T,S}}} where {T,S}
println(A <: B)
println(A <: C)
