# Core's array types as values (#2058, layer 2): `Array`, `DenseArray` and their aliases `Vector`,
# `Matrix`, `DenseVector` and `DenseMatrix`, each a `UnionAll`; their instances print by the alias
# rc1 picks, and meet rc1's subtype relations. There are no array values yet (#2059, #2060).
for T in (Array, DenseArray, Vector, Matrix, DenseVector, DenseMatrix)
    println(T, " ", typeof(T))
end
println(Vector{Int}, " ", Matrix{Float64}, " ", Array{Int, 3}, " ", Array{Int, 0})
println(Array{Int, 1}, " ", DenseArray{Int, 1}, " ", DenseVector{Int}, " ", DenseMatrix{Int})
println(Array{Int, Int}, " ", Core.Array{Int, 2}, " ", AbstractArray{Int, 2})
println(Vector{Int} === Array{Int, 1}, " ", AbstractArray{Int, 1} === AbstractVector{Int})
println(typeof(Vector{Int}), " ", Vector{Int} isa DataType)
println(Vector{Int} <: AbstractVector{Int}, " ", Vector{Int} <: DenseVector{Int}, " ", Matrix{Int} <: AbstractMatrix{Int})
println(Vector{Int} <: AbstractVector{Float64}, " ", Vector{Int} <: Matrix{Int}, " ", DenseVector{Int} <: Vector{Int})
println(Vector{Int} <: AbstractArray{Int, 1}, " ", Array{Int, 3} <: AbstractArray{Int, 3}, " ", Array{Int, 3} <: AbstractVector{Int})
h(x::Type{Vector{Int}}) = 1
h(x) = 2
println(h(Vector{Int}), " ", h(Matrix{Int}), " ", h(Array{Int, 1}))
println(Union{Vector{Int}, Int})
f(x::Vector{T}) where T = 1
f(x::Matrix{Int}) = 2
f(x) = 3
println(f(1), " ", f((1, 2)), " ", f(1:3))
