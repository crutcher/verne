# Lifted by: #4639
# Base's methods for its arrays take a value of a type under `AbstractArray`, and fail where the type lacks one of its
# own: `-v` asks for `size`, and `v[1]` is an error about indexing. The builtin's own `MethodError` would be wrong.
struct M{T} <: AbstractMatrix{T}
    x::T
end
m = M(1)
try
    println(-m)
catch e
    println(e isa MethodError)
end
