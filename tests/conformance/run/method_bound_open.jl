# A method whose `T` has a bound that is itself a `where` type (`Ptr`, `AbstractRange`), called: once as
# an argument, twice, and as `Type{T}`, each beside a method that takes everything else (#4268).
only_ptr(x::T) where {T <: Ptr} = "pointer"
only_range(x::T) where {T <: AbstractRange} = "range"
println(only_ptr(C_NULL), " ", only_range(1:2))
c(::Type{T}, x::T) where {T <: Ptr} = "pointer"
c(::Type{T}, x::T) where {T} = "any"
println(c(Int64, 1))
k(x::T) where {T <: Ptr} = "pointer"
k(x) = "any"
println(k(C_NULL), " ", k(1), " ", k(1:3), " ", k(Ptr{Int64}))
same(r::T, s::T) where {T <: AbstractRange} = "same"
same(r, s) = "other"
println(same(1:2, 1:3), " ", same(1, 2), " ", same(1, 1:2), " ", same(1:2, 1))
made(::Type{T}, r::Int64) where {T <: AbstractRange} = "to a range"
made(T, r) = "other"
println(made(UnitRange{Int64}, 1), " ", made(Int64, 1), " ", made(UnitRange{Int64}, 1.0))
two(x::T, y::S) where {T <: Ptr, S <: Integer} = "pointer, integer"
two(x, y) = "other"
println(two(C_NULL, 1), " ", two(C_NULL, 1.0), " ", two(1, 1))
# Two such bounds, and a bound beside an argument whose type has a parameter of its own.
turn(::Type{T}, r::AbstractRange) where {T <: AbstractRange} = "to a range"
turn(T, r) = "other"
println(turn(UnitRange{Int64}, 1:2), " ", turn(Int64, 1:2), " ", turn(UnitRange{Int64}, 1))
both(x::T, y::S) where {T <: Ptr, S <: AbstractRange} = "pointer, range"
both(x, y) = "other"
println(both(C_NULL, 1:2), " ", both(C_NULL, 1), " ", both(1:2, 1:2))
beside(p::Ptr, r::AbstractRange) = "pointer, range"
beside(p, r) = "other"
println(beside(C_NULL, 1:2), " ", beside(C_NULL, 1), " ", beside(1:2, 1:2))
