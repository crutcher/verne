# julia 1.14.0
# Open types over a program's own types, as Julia writes them: a parameter left out, a bound, two
# parameters, and a union whose order doesn't hang on a declared name (#1237, #1236).
struct P{T}
    x::T
end
struct R{T<:Real}
    x::T
end
struct Q{S,T<:Integer}
    x::S
    y::T
end
struct Zed{T}
    x::T
end
println(P{<:Integer})
println(P{T} where T<:Real)
println(R{T} where T)
println(R)
println(Q{S,Int64} where S)
println(Q{S,T} where {T<:Int64,S})
println(Vector{P{T}} where T)
println(P{P{T}} where T)
println(Tuple{P{T},T} where T)
println(Union{P{T},Nothing} where T)
println(Union{P{T},T} where T)
println(Type{P{T}} where T)
println(P{Int64} <: P{<:Integer}, " ", P{Int64} <: P{Integer})
