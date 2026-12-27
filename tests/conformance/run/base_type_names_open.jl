# Base's builtin type names applied to a method's static parameter (#2964, layer 2): `AbstractVector{T}`,
# `AbstractRange{T}` and `OrdinalRange{T, T}` over a `TypeVar`, open types of the open store, which the
# method's signature binds.
f(r::AbstractVector{T}) where T = T
println(f(1:3))
g(r::AbstractRange{T}) where T<:Integer = T
println(g(1:3))
h(x::Tuple{AbstractRange{T}}) where T = T
println(h((1:3,)))
k(s, r::OrdinalRange{T, T}) where T = (s, T)
println(k(1, 1:3))
m(r::AbstractUnitRange{T}, x::T) where T = x + last(r)
println(m(1:3, 4))
