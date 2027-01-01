# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/iterators.jl:1674-1679
@inline function _only(x, ::typeof(first))
    @boundscheck if length(x) != 1
        throw(ArgumentError("Collection must contain exactly 1 element"))
    end
    @inbounds first(x)
end

#@ base/iterators.jl:1684-1684
only(x::Tuple{Any}) = x[1]

#@ base/iterators.jl:1685-1687
only(x::Tuple) = throw(
    ArgumentError("Tuple contains $(length(x)) elements, must contain exactly 1 element")
)

#@ base/iterators.jl:1701-1703
struct IterableStatePairs{T}
    x::T
end

#@ base/iterators.jl:1705-1705
IteratorSize(::Type{<:IterableStatePairs{T}}) where T = IteratorSize(T)

#@ base/iterators.jl:1706-1706
length(x::IterableStatePairs) = length(x.x)

#@ base/iterators.jl:1707-1707
Base.eltype(::Type{IterableStatePairs{T}}) where T = Pair{<:Any, eltype(T)}

#@ base/iterators.jl:1709-1713
function iterate(x::IterableStatePairs, state=first(keys(x.x)))
    it = iterate(x.x, state)
    it === nothing && return nothing
    (state => first(it), last(it))
end

#@ base/iterators.jl:1726-1726
pairs(s::AbstractString) = IterableStatePairs(s)

#@ base/iterators.jl:1754-1754
nth(itr, n::Integer) = _nth(IteratorSize(itr), itr, n)

#@ base/iterators.jl:1755-1755
nth(itr::Cycle{I}, n::Integer) where I = _nth(IteratorSize(I), itr, n)

#@ base/iterators.jl:1756-1756
nth(itr::Flatten{Take{Repeated{O}}}, n::Integer) where O = _nth(IteratorSize(O), itr, n)

#@ base/iterators.jl:1757-1757
@propagate_inbounds nth(itr::AbstractArray, n::Integer) = itr[begin + Int(n) - 1]

#@ base/iterators.jl:1778-1788
function _nth(::IteratorSize, itr, n::Integer)
    # unrolled version of `first(drop)`
    n > 0 || throw(BoundsError(itr, n))
    y = iterate(itr)
    for _ in 1:n-1
        y === nothing && break
        y = iterate(itr, y[2])
    end
    y === nothing && throw(BoundsError(itr, n))
    y[1]
end

#@ base/iterators.jl:1790-1793
function _nth(::IteratorSize, z::Zip, n::Integer)
    n > 0 || throw(BoundsError(z, n))
    return Base.map(nth(n), z.is)
end

#@ base/iterators.jl:1814-1814
nth(n::Integer) = Base.Fix2(nth, n)
