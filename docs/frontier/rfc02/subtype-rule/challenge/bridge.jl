const U = Union{Int,String}
A = Tuple{T,T,Ref{S}} where {T<:U,S<:T}
C = Tuple{T,T,Ref{S}} where {S<:U,S<:T<:U}
B = Union{Tuple{Int,Int,Ref},Tuple{String,String,Ref}}
f(x::T, y::T, v::Ref{S}) where {T<:U,S<:T} = :first
g(x::T, y::T, v::Ref{S}) where {S<:U,S<:T<:U} = :second
println((A <: C, C <: A, A <: B, C <: B))
for v in ((1, "", Ref{Int}(1)), (1, "", Ref{U}(1)), (1, 1, Ref{Int}(1)))
    println((v isa A, v isa C, v isa B, try f(v...) catch e typeof(e) end, try g(v...) catch e typeof(e) end))
end
