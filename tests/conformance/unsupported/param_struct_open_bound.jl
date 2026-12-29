# A parametric struct whose bound reads an earlier parameter (#1702): lowering gives each `TypeVar` as 1.14
# does, but the open store doesn't declare a struct over a variable with an open bound yet.
# Lifted by: #1236
struct R{T, S<:AbstractVector{T}}
    x::S
    y::Vector{T}
end
println(R{Int, Vector{Int}})
