# A parametric struct whose supertype is a `Union` (#1236, #3249): Julia's `jl_check_valid_supertype` words
# its error for it, `cannot subtype a Union type`.
println(1)
struct R{T} <: Union{T, Int}
    x::T
end
println(R)
