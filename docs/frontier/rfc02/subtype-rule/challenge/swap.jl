# Two equivalent placements of S <: T when the diagonal condition
# depends only on occurrences in the argument list.
f(v::Vector{S}, x::T, y::T) where {T,S<:T} = :first
g(v::Vector{S}, x::T, y::T) where {S,T>:S} = :second
A = Tuple{Vector{S},T,T} where {T,S<:T}
B = Tuple{Vector{S},T,T} where {S,T>:S}
D = Tuple{Vector,T,T} where T
println((A <: B, B <: A, A <: D, B <: D))
for v in ((Int[], 1, 2.0), (Real[], 1, 1), (Int[], 1, 1))
    println((v, v isa A, v isa B, try f(v...) catch e typeof(e) end, try g(v...) catch e typeof(e) end))
end
