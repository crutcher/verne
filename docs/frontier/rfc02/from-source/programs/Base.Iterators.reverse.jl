# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0405 is one program asking for Base.Iterators.reverse.
# which on the original calls selected iterators.jl:156.

# base/array.jl:23
const AbstractVector{T} = AbstractArray{T,1}

# base/number.jl:405
one(::Type{T}) where {T<:Number} = convert(T,1)

# base/number.jl:431
oneunit(::Type{T}) where {T} = T(one(T))

# base/number.jl:364
zero(::Type{T}) where {T<:Number} = convert(T,0)

# base/range.jl:745
step(r::AbstractUnitRange{T}) where {T} = oneunit(T) - zero(T)

# base/array.jl:2290-2300
# In Main, $f → Base.$f.
for (f,_f) in ((:reverse,:_reverse), (:reverse!,:_reverse!))
    @eval begin
        Base.$f(A::AbstractVector; dims::D=:) where {D} = $_f(A, dims)
        $_f(A::AbstractVector, ::Colon) = Base.$f(A, firstindex(A), lastindex(A))
        $_f(A::AbstractVector, dim::Tuple{Integer}) = $_f(A, first(dim))
        function $_f(A::AbstractVector, dim::Integer)
            dim == 1 || _throw_argerror(LazyString("invalid dimension ", dim, " ≠ 1"))
            return $_f(A, :)
        end
    end
end

# base/int.jl:96
negate(x) = -x

# base/range.jl:1457
_reverse(r::OrdinalRange, ::Colon) = (:)(last(r), negate(step(r)), first(r))

# base/iterators.jl:156
reverse(R::AbstractRange) = Base.reverse(R) # copying ranges is cheap

# Calls
println(reverse(1:0))
println(reverse(1:1))
println(reverse(-2:2))
println(reverse(0:5))
println(reverse(4:9))
println(reverse(-5:-2))
