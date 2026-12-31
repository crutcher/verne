# A method with a bound that is itself a `where` type, as `Vector` and `Ref` are, applies to no call of
# another function, nor to one with another number of arguments.
f(x::Int64) = "f"
g(x::T, y::T) where {T <: Integer} = "g"
println(f(1))
k(x::T) where {T <: Vector} = "k"
k(x::T, y::T, z) where {T <: Ref} = "k, 3"
k(x::T, y, z, more...) where {T <: AbstractVector{<:Integer}} = "k, 3 and more"
k(x, y) = "k, 2"
println(f(1), " ", g(1, 2))
println(isnothing(1), " ", isnothing(nothing))
println(k(1, 2))
