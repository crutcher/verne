# Base's builtin type names as values (#2355): `AbstractArray`, its aliases `AbstractVector` and
# `AbstractMatrix`, and the range types of rc1's range.jl, each a `UnionAll` with rc1's subtype relations.
# `isa AbstractArray` and a method on a bare wrapper are refused: see unsupported/base_type_wrapper_*.jl.
for T in (AbstractArray, AbstractVector, AbstractMatrix, AbstractRange, OrdinalRange, AbstractUnitRange, UnitRange)
    println(T, " ", typeof(T))
end
println(AbstractVector{Int})
println(AbstractRange{Int}, " ", OrdinalRange{Int, Int}, " ", AbstractUnitRange{Int}, " ", UnitRange{Int})
println(UnitRange{Int} === typeof(1:3))
println(AbstractRange{Float64})
println(AbstractMatrix{Float64})
r = 1:3
println(r isa UnitRange, " ", r isa AbstractUnitRange, " ", r isa OrdinalRange, " ", r isa AbstractRange)
println(r isa AbstractVector, " ", r isa AbstractVector{Int}, " ", r isa AbstractMatrix{Int})
println(r isa AbstractRange{Int}, " ", r isa AbstractVector{Int}, " ", r isa AbstractRange{Float64})
println(typeof(r) <: AbstractVector{Int}, " ", UnitRange{Int} <: AbstractRange{Int})
println(AbstractUnitRange{Int} <: OrdinalRange{Int, Int}, " ", AbstractRange{Int} <: AbstractUnitRange{Int})
println(1 isa AbstractRange, " ", (1, 2) isa AbstractVector, " ", "ab" isa AbstractVector)
println(AbstractRange === AbstractRange, " ", AbstractRange === AbstractUnitRange)
g(x::AbstractVector{Int}) = 1
g(x) = 2
println(g(1:3), " ", g((1, 2)))
println(AbstractUnitRange{Int} <: AbstractRange, " ", UnitRange{Int} <: AbstractUnitRange)
println(Union{AbstractRange{Int}, Int})
