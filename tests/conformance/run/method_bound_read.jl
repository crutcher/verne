# A body that reads the variable of a bound that is itself a `where` type, such as `T <: Ptr` (#4268).
g(x::T) where {T <: Ptr} = T
println(g(C_NULL))
r(x::T) where {T <: AbstractRange} = T
println(r(1:2))
both(x::T, y::S) where {T <: Ptr, S <: Integer} = (S, T)
println(both(C_NULL, 1))
same(x::T, y::T) where {T <: AbstractRange} = T
println(same(1:2, 3:4))
# Beside an argument whose type has a parameter of its own.
beside(x::T, r::AbstractRange) where {T} = T
println(beside(1, 1:2), " ", beside("a", 1:2))
made(::Type{T}, r::AbstractRange) where {T <: AbstractRange} = T
println(made(UnitRange{Int64}, 1:2))
# The form of `convert` in range.jl.
conv(::Type{T}, r::AbstractRange) where {T <: AbstractRange} = r isa T ? r : T(r)
println(conv(UnitRange{Int64}, 1:2), " ", conv(AbstractRange{Int64}, 1:2))
# `T` named, and used for the value too; twice beside the open element, where two types leave the method out.
named(::Type{T}, x::T) where {T <: Ptr} = T
println(named(Ptr{Nothing}, C_NULL))
two(x::T, y::T, r::AbstractRange) where {T} = T
two(x, y, r) = "other"
println(two(1, 2, 1:2), " ", two(1, 2.0, 1:2))
