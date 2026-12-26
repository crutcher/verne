# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0309 is one program asking for Ref{Int64}.
# which on the original calls selected refpointer.jl:147.

# base/refvalue.jl:5-10
mutable struct RefValue{T} <: Ref{T}
    x::T
    RefValue{T}() where {T} = new()
    RefValue{T}(x) where {T} = new(x)
end
RefValue(x::T) where {T} = RefValue{T}(x)

# base/refpointer.jl:147
    Ref{T}(x) where {T} = RefValue{T}(x) # Ref{T}(x)

# Calls
println(Ref{Int64}(0).x)
println(Ref{Int64}(1).x)
println(Ref{Int64}(-1).x)
println(Ref{Int64}(2).x)
println(Ref{Int64}(-7).x)
println(Ref{Int64}(42).x)
println(Ref{Int64}(typemin(Int)).x)
println(Ref{Int64}(typemax(Int)).x)
