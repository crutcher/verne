# A method can miss by function, arity or one required argument, even when
# another argument has a union that dispatch cannot decide (#3215).
d(y::Union{T,Vector{T}}) where {T} = 1
g(x::Int) = x + 1
println(g(2))
d() = 8
println(d())

h(y::Union{Type{T},T}, x::Float64) where {T} = 2
h(y, x::Int) = 4
println(h(1, 2))

k(y::Union{T,Vector{T}}, z...) where {T} = 5
println(g(3))
