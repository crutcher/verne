# A call that a method misses by the name of its bound (`Ptr`, `AbstractArray`) at one argument, whatever
# the search says about the others (#3782).
same(a::T, b::T) where {T <: AbstractArray} = "same"
same(a, b) = "other"
println(same(1:3, UnitRange{Int64}), " ", same(1:3, (1,)))
ptr(x::T, ::Type{T}) where {T <: Ptr} = "pointer"
ptr(x, T) = "other"
println(ptr(1.5, Ptr{Int64}))
third(x::T, p::Ptr, y::T) where {T <: AbstractVector} = "vectors"
third(x, p, y) = "other"
println(third(1:3, C_NULL, Int64))
