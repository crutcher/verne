# Only the string branch of f and the fallback of cross are discovered.
f(x) = 1
f(::Int) = 2
cross(x, ::Int) = 3
cross(::Int, y) = 4
t1() = f("a")
t2() = cross("a", 1)
t3() = (convert(Int, 1) == 1 && show(stdout, 1); nothing)

# A false negative in the definition's subtype judgement (F102).
deep(x) = 1
deep(::Array{Int,C}) where {A,B<:A,C<:B} = 2
t4() = deep(1)
t5() = deep(Float64[])

# The lower bound matters even when the upper bound is bottom.
bounded(x) = 1
bounded(::T) where {Tuple{Int}<:T<:Union{}} = 2
bounded(::String) = 3
bounded(::Float64) = 4
t6() = bounded((1.0,))

# The trace uses a type object. The missing specialization is for
# another type object of the very same kind.
picktype(::Type) = 1
picktype(::Type{Int}) = 2
t7() = picktype(Float64)

# Any has no method for this call. A new child of Parent inherits one.
abstract type Parent end
(::Type{T})(::Int) where T<:Parent = 3
t8() = (identity(Parent); applicable(Any, 1))
