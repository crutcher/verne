# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0268 is one program asking for isassigned.
# which on the original calls selected refvalue.jl:36.

# base/refvalue.jl:5-10
mutable struct RefValue{T} <: Ref{T}
    x::T
    RefValue{T}() where {T} = new()
    RefValue{T}(x) where {T} = new(x)
end
RefValue(x::T) where {T} = RefValue{T}(x)

# base/refvalue.jl:36
isassigned(x::RefValue) = isdefined(x, :x)

# Calls
println(isassigned(RefValue(0)))
println(isassigned(RefValue(1)))
println(isassigned(RefValue(-1)))
println(isassigned(RefValue(2)))
println(isassigned(RefValue(-7)))
println(isassigned(RefValue(42)))
println(isassigned(RefValue(typemin(Int))))
println(isassigned(RefValue(typemax(Int))))
