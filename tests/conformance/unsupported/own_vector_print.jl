# Lifted by: #4639
# Base prints a vector by its `size` and its elements; without a `size` it throws.
struct V{T} <: AbstractVector{T}
    x::T
end
struct H{T}
    v::T
end
try
    println(string(H(V(1))))
catch e
    println(e isa MethodError)
end
