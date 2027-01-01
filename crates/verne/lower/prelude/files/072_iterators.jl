# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/iterators.jl:1456-1456
IteratorEltype(::Type{PartitionIterator{T}}) where {T} = IteratorEltype(T)

#@ base/iterators.jl:1457-1457
IteratorEltype(::Type{PartitionIterator{T}}) where {T<:AbstractArray} = EltypeUnknown()

#@ base/iterators.jl:1458-1458
IteratorEltype(::Type{PartitionIterator{T}}) where {T<:Vector} = IteratorEltype(T)

#@ base/iterators.jl:1460-1460
partition_iteratorsize(::HasShape) = HasLength()

#@ base/iterators.jl:1461-1461
partition_iteratorsize(isz) = isz

#@ base/iterators.jl:1462-1464
function IteratorSize(::Type{PartitionIterator{T}}) where {T}
    partition_iteratorsize(IteratorSize(T))
end

#@ base/iterators.jl:1466-1469
function length(itr::PartitionIterator)
    l = length(itr.c)
    return cld(l, itr.n)
end

#@ base/iterators.jl:1471-1475
function iterate(itr::PartitionIterator{<:AbstractRange}, state = firstindex(itr.c))
    state > lastindex(itr.c) && return nothing
    r = min(state + itr.n - 1, lastindex(itr.c))
    return @inbounds itr.c[state:r], r + 1
end

#@ base/iterators.jl:1477-1481
function iterate(itr::PartitionIterator{<:AbstractArray}, state = firstindex(itr.c))
    state > lastindex(itr.c) && return nothing
    r = min(state + itr.n - 1, lastindex(itr.c))
    return @inbounds Base.view(itr.c, state:r), r + 1
end

#@ base/iterators.jl:1483-1483
struct IterationCutShort; end

#@ base/iterators.jl:1485-1503
function iterate(itr::PartitionIterator, state...)
    # This is necessary to remember whether we cut the
    # last element short. In such cases, we do return that
    # element, but not the next one
    state === (IterationCutShort(),) && return nothing
    v = Vector{eltype(itr.c)}(undef, itr.n)
    i = 0
    y = iterate(itr.c, state...)
    while y !== nothing
        i += 1
        v[i] = y[1]
        if i >= itr.n
            break
        end
        y = iterate(itr.c, y[2])
    end
    i === 0 && return nothing
    return resize!(v, i), y === nothing ? IterationCutShort() : y[2]
end

#@ base/iterators.jl:1590-1590
approx_iter_type(itrT::Type) = _approx_iter_type(itrT, Base._return_type(iterate, Tuple{itrT}))

#@ base/iterators.jl:1593-1597
function doiterate(itr, valstate::Union{Nothing, Tuple{Any, Any}})
    valstate === nothing && return nothing
    _, st = valstate
    return iterate(itr, st)
end

#@ base/iterators.jl:1598-1604
function _approx_iter_type(itrT::Type, vstate::Type)
    vstate <: Union{Nothing, Tuple{Any, Any}} || return Any
    vstate <: Union{} && return Union{}
    itrT <: Union{} && return Union{}
    nextvstate = Base._return_type(doiterate, Tuple{itrT, vstate})
    return (nextvstate <: vstate ? vstate : Any)
end

#@ base/iterators.jl:1660-1660
@propagate_inbounds only(x) = _only(x, iterate)

#@ base/iterators.jl:1662-1672
@propagate_inbounds function _only(x, ::typeof(iterate))
    i = iterate(x)
    @boundscheck if i === nothing
        throw(ArgumentError("Collection is empty, must contain exactly 1 element"))
    end
    (ret, state) = i::NTuple{2,Any}
    @boundscheck if iterate(x, state) !== nothing
        throw(ArgumentError("Collection has multiple elements, must contain exactly 1 element"))
    end
    return ret
end

#@ base/iterators.jl:1674-1679
@inline function _only(x, ::typeof(first))
    @boundscheck if length(x) != 1
        throw(ArgumentError("Collection must contain exactly 1 element"))
    end
    @inbounds first(x)
end

#@ base/iterators.jl:1681-1681
@propagate_inbounds only(x::IdDict) = _only(x, first)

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

#@ base/iterators.jl:1759-1765
function _nth(::Union{HasShape, HasLength}, itr::Cycle{I}, n::Integer) where {I}
    N = length(itr.xs)
    N == 0 && throw(BoundsError(itr, n))

    # prevents wrap around behaviour and inherit the error handling
    return nth(itr.xs, n > 0 ? mod1(n, N) : n)
end

#@ base/iterators.jl:1768-1776
function _nth(::Union{HasShape, HasLength}, itr::Flatten{Take{Repeated{O}}}, n::Integer) where {O}
    cycles = itr.it.n
    torepeat = itr.it.xs.x
    k = length(torepeat)
    (k == 0 || cld(n, k) > cycles) && throw(BoundsError(itr, n))

    # prevent wrap around behaviour and inherit the error handling
    return nth(torepeat, n > 0 ? mod1(n, k) : n)
end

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
