# `Type`, a `Type{…}` or a tuple as a type name's parameter, `Type` written short or as `Type{T} where T` (#1006):
# a builtin type name and a struct both make the instance.
struct P{T} end
println(Vector{Tuple{Type{T} where T}})
println(Vector{Tuple{Type}})
println(Vector{Tuple{Type{T} where T}} === Vector{Tuple{Type}})
println(Vector{Type{Type{T} where T}})
println(Vector{Type{Type}} === Vector{Type{Type{T} where T}})
println(Matrix{Tuple{Type{T} where T, Int}})
println(AbstractVector{Tuple{Type{T} where T}})
println(Ref{Tuple{Type{T} where T, Int}})
println(1 isa Ref{Tuple{Type{T} where T, Int}})
println(P{Type{Type{T} where T}})
println(P{Type{Type{T} where T}}())
println(P{Type{Type}} === P{Type{Type{T} where T}})
println(Vector{Tuple{P{Type{T} where T}}})
# The same with other tuples and types.
println(Vector{Tuple{Int}}, " ", Vector{Tuple{Int}} === Vector{Tuple{String}})
println(Vector{Type{Int}}, " ", Vector{Type{Int}} === Vector{Type{String}})
println(Vector{Type{Int}} <: Vector{<:Type}, " ", Vector{Type{Int}} <: Vector{Type})
println(Vector{Any}, " ", Vector{Int} <: Vector{Any}, " ", Vector{Tuple{Int}} <: Vector{<:Tuple})
println(P{Type{Int}}, " ", P{Type{Int}}() isa P{Type{Int}}, " ", P{Type{Int}}() isa P{Type{String}})
f(x) = 0
f(x::Type{Vector{Tuple{Type}}}) = 1
f(x::Type{Vector{Type{Int}}}) = 2
println(f(Vector{Tuple{Type{T} where T}}), f(Vector{Type{Int}}), f(Vector{Type{String}}))
