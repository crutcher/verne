# A parametric struct whose supertype isn't abstract (#1236): Julia's error, as `jl_check_valid_supertype`
# words it for a data type, here `Vector{T}`, an application over the struct's parameter.
println(1)
struct R{T} <: Vector{T}
    x::T
end
println(2)
