# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0323 is one program asking for LinearIndices.
# which on the original calls selected indices.jl:478.

# base/indices.jl:477-479
struct LinearIndices{N,R<:NTuple{N,AbstractUnitRange{Int}}} <: AbstractArray{Int,N}
    indices::R
end

# Calls
println(LinearIndices((1:0, 1:2)).indices)
println(LinearIndices((1:1, 1:2)).indices)
println(LinearIndices((-2:2, 1:2)).indices)
println(LinearIndices((0:5, 1:2)).indices)
println(LinearIndices((4:9, 1:2)).indices)
println(LinearIndices((-5:-2, 1:2)).indices)
