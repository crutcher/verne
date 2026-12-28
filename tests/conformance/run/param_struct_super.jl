# A parametric struct whose supertype has parameters (#1236): `mutable struct RefValue{T} <: Ref{T}`, as
# Base declares it, and others under a builtin abstract type name.
mutable struct RefValue2{T} <: Ref{T}
    x::T
end
println(RefValue2{Int} <: Ref{Int})
println(RefValue2{Int} <: Ref{Float64})
println(RefValue2{Int8})
struct W{T} <: AbstractVector{T}
    a::T
end
println(W{Int8} <: AbstractVector{Int8})
println(W{Int8} <: AbstractArray{Int8, 1})
println(W{Int8} <: AbstractVector{Int16})
struct V{T<:Integer} <: AbstractRange{T}
    a::T
end
println(V{Int} <: AbstractRange{Int})
println(V{Int8} <: AbstractVector{Int8})
println(V{Int8} <: AbstractRange{Int})
struct X{T} <: Ref{Vector{T}}
    a::T
end
println(X{Int} <: Ref{Vector{Int}})
println(X{Int} <: Ref{Int})
struct Y{T} <: Ref{Int}
    a::T
end
println(Y{Int8} <: Ref{Int})
