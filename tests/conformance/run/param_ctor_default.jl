# An inner constructor with a default value: two methods, each with its own static parameters (#1704).
struct D{T}
    a::T
    b::T
    D{T}(a, b=a) where {T} = new{T}(a, b)
end
println(D{Int}(1)); println(D{Int}(1, 5))
