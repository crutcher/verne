# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0380 is one program asking for Ref.
# which on the original calls selected refpointer.jl:145.

# base/refvalue.jl:5-10
mutable struct RefValue{T} <: Ref{T}
    x::T
    RefValue{T}() where {T} = new()
    RefValue{T}(x) where {T} = new(x)
end
RefValue(x::T) where {T} = RefValue{T}(x)

# base/refpointer.jl:145
    Ref(x::Any) = RefValue(x)

# Calls
println(Ref(0).x)
println(Ref(1).x)
println(Ref(-1).x)
println(Ref(2).x)
println(Ref(-7).x)
println(Ref(42).x)
println(Ref(typemin(Int)).x)
println(Ref(typemax(Int)).x)
