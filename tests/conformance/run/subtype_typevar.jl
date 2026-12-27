# A variable isn't a type to `<:` (#1236, test/core.jl:175): rc1's `TypeError`, as `jl_is_type` finds of
# each argument. A type that holds the variable is one.
T = TypeVar(:T)
println(Tuple{T} <: Any)
println(Int <: Union{})
Any <: T
