# A parametric struct whose supertype is a `Union` (#1236): Julia's `jl_check_valid_supertype` words its
# error for it (`cannot subtype a Union type`), and for a tuple, a `TypeVar`, `Type{…}` and a `UnionAll`,
# otherwise than `can only subtype abstract types`; refused until those are written.
# Lifted by: #1236
struct R{T} <: Union{T, Int}
    x::T
end
println(R)
