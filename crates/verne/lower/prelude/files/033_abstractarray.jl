# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/abstractarray.jl:1368-1372
function getindex(A::AbstractArray, I...)
    @_propagate_inbounds_meta
    error_if_canonical_getindex(IndexStyle(A), A, I...)
    _getindex(IndexStyle(A), A, to_indices(A, I)...)
end

#@ base/abstractarray.jl:1374-1374
@propagate_inbounds getindex(A::Array, i1::Integer, I::Integer...) = A[to_indices(A, (i1, I...))...]

#@ base/abstractarray.jl:1376-1376
@inline unsafe_getindex(A::AbstractArray, I...) = @inbounds getindex(A, I...)

#@ base/abstractarray.jl:1378-1382
struct CanonicalIndexError <: Exception
    func::String
    type::Any
    CanonicalIndexError(func::String, @nospecialize(type)) = new(func, type)
end

#@ base/abstractarray.jl:1384-1385
error_if_canonical_getindex(::IndexLinear, A::AbstractArray, ::Int) =
    throw(CanonicalIndexError("getindex", typeof(A)))

#@ base/abstractarray.jl:1388-1388
error_if_canonical_getindex(::IndexStyle, ::AbstractArray, ::Any...) = nothing

#@ base/abstractarray.jl:1391-1392
_getindex(::IndexStyle, A::AbstractArray, I...) =
    error("getindex for $(typeof(A)) with types $(typeof(I)) is not supported")

#@ base/abstractarray.jl:1395-1395
_getindex(::IndexLinear, A::AbstractVector, i::Int) = (@_propagate_inbounds_meta; getindex(A, i))  # ambiguity resolution in case packages specialize this (to be avoided if at all possible, but see Interpolations.jl)

#@ base/abstractarray.jl:1396-1396
_getindex(::IndexLinear, A::AbstractArray, i::Int) = (@_propagate_inbounds_meta; getindex(A, i))

#@ base/abstractarray.jl:1397-1402
function _getindex(::IndexLinear, A::AbstractArray, I::Vararg{Int,M}) where M
    @inline
    @boundscheck checkbounds(A, I...) # generally _to_linear_index requires bounds checking
    @inbounds r = getindex(A, _to_linear_index(A, I...))
    r
end

#@ base/abstractarray.jl:1403-1403
_to_linear_index(A::AbstractArray, i::Integer) = i

#@ base/abstractarray.jl:1404-1404
_to_linear_index(A::AbstractVector, i::Integer, I::Integer...) = i

#@ base/abstractarray.jl:1405-1405
_to_linear_index(A::AbstractArray) = first(LinearIndices(A))

#@ base/abstractarray.jl:1406-1406
_to_linear_index(A::AbstractArray, I::Integer...) = (@inline; _sub2ind(A, I...))

#@ base/abstractarray.jl:1409-1414
function _getindex(::IndexCartesian, A::AbstractArray, I::Vararg{Int,M}) where M
    @inline
    @boundscheck checkbounds(A, I...) # generally _to_subscript_indices requires bounds checking
    @inbounds r = getindex(A, _to_subscript_indices(A, I...)...)
    r
end

#@ base/abstractarray.jl:1419-1419
_to_subscript_indices(A::AbstractArray, i::Integer) = (@inline; _unsafe_ind2sub(A, i))

#@ base/abstractarray.jl:1420-1420
_to_subscript_indices(A::AbstractArray{T,N}) where {T,N} = (@inline; map(first, axes(A)))

#@ base/abstractarray.jl:1424-1428
function _to_subscript_indices(A::AbstractArray{T,N}, I::Integer...) where {T,N}
    @inline
    J, Jrem = IteratorsMD.split(I, Val(N))
    _to_subscript_indices(A, J, Jrem)
end

#@ base/abstractarray.jl:1429-1430
_to_subscript_indices(A::AbstractArray, J::Tuple, Jrem::Tuple{}) =
    __to_subscript_indices(A, axes(A), J, Jrem)

#@ base/abstractarray.jl:1436-1436
_to_subscript_indices(A, J::Tuple, Jrem::Tuple) = J # already bounds-checked, safe to drop

#@ base/abstractarray.jl:1438-1438
_remaining_size(::Tuple{Any}, t::Tuple) = t

#@ base/abstractarray.jl:1439-1439
_remaining_size(h::Tuple, t::Tuple) = (@inline; _remaining_size(tail(h), tail(t)))

#@ base/abstractarray.jl:1440-1440
_unsafe_ind2sub(::Tuple{}, i) = () # _ind2sub may throw(BoundsError()) in this case

#@ base/abstractarray.jl:1441-1441
_unsafe_ind2sub(sz, i) = (@inline; _ind2sub(sz, i))

#@ base/abstractarray.jl:1469-1473
function setindex!(A::AbstractArray, v, I...)
    @_propagate_inbounds_meta
    error_if_canonical_setindex(IndexStyle(A), A, I...)
    _setindex!(IndexStyle(A), A, v, to_indices(A, I)...)
end

#@ base/abstractarray.jl:1474-1478
function unsafe_setindex!(A::AbstractArray, v, I...)
    @inline
    @inbounds r = setindex!(A, v, I...)
    r
end

#@ base/abstractarray.jl:1480-1481
error_if_canonical_setindex(::IndexLinear, A::AbstractArray, ::Int) =
    throw(CanonicalIndexError("setindex!", typeof(A)))

#@ base/abstractarray.jl:1484-1484
error_if_canonical_setindex(::IndexStyle, ::AbstractArray, ::Any...) = nothing

#@ base/abstractarray.jl:1487-1488
_setindex!(::IndexStyle, A::AbstractArray, v, I...) =
    error("setindex! for $(typeof(A)) with types $(typeof(I)) is not supported")

#@ base/abstractarray.jl:1491-1491
_setindex!(::IndexLinear, A::AbstractArray, v, i::Int) = (@_propagate_inbounds_meta; setindex!(A, v, i))

#@ base/abstractarray.jl:1492-1497
function _setindex!(::IndexLinear, A::AbstractArray, v, I::Vararg{Int,M}) where M
    @inline
    @boundscheck checkbounds(A, I...)
    @inbounds r = setindex!(A, v, _to_linear_index(A, I...))
    r
end

#@ base/abstractarray.jl:1504-1509
function _setindex!(::IndexCartesian, A::AbstractArray, v, I::Vararg{Int,M}) where M
    @inline
    @boundscheck checkbounds(A, I...)
    @inbounds r = setindex!(A, v, _to_subscript_indices(A, I...)...)
    r
end

#@ base/abstractarray.jl:1523-1523
function unsetindex! end

#@ base/abstractarray.jl:1551-1551
function parent end

#@ base/abstractarray.jl:1553-1553
parent(a::AbstractArray) = a

#@ base/abstractarray.jl:1571-1571
unalias(dest, A::AbstractArray) = mightalias(dest, A) ? unaliascopy(A) : A

#@ base/abstractarray.jl:1572-1572
unalias(dest, A::AbstractRange) = A

#@ base/abstractarray.jl:1573-1573
unalias(dest, A) = A

#@ base/abstractarray.jl:1587-1587
unaliascopy(A::Array) = copy(A)

#@ base/abstractarray.jl:1588-1588
unaliascopy(A::AbstractArray)::typeof(A) = (@noinline; _unaliascopy(A, copy(A)))

#@ base/abstractarray.jl:1589-1589
_unaliascopy(A::T, C::T) where {T} = C

#@ base/abstractarray.jl:1590-1597
function _unaliascopy(A, C)
    Aw = typename(typeof(A)).wrapper
    throw(ArgumentError(LazyString("an array of type `", Aw, "` shares memory with another argument ",
    "and must make a preventative copy of itself in order to maintain consistent semantics, ",
    "but `copy(::", typeof(A), ")` returns a new array of type `", typeof(C), "`.\n",
    """To fix, implement:
        `Base.unaliascopy(A::""", Aw, ")::typeof(A)`")))
end

#@ base/abstractarray.jl:1598-1598
unaliascopy(A) = A

#@ base/abstractarray.jl:1608-1608
mightalias(A::AbstractArray, B::AbstractArray) = !isbits(A) && !isbits(B) && !isempty(A) && !isempty(B) && !_isdisjoint(dataids(A), dataids(B))

#@ base/abstractarray.jl:1609-1609
mightalias(x, y) = false

#@ base/abstractarray.jl:1611-1611
_isdisjoint(as::Tuple{}, bs::Tuple{}) = true

#@ base/abstractarray.jl:1612-1612
_isdisjoint(as::Tuple{}, bs::Tuple{UInt}) = true

#@ base/abstractarray.jl:1613-1613
_isdisjoint(as::Tuple{}, bs::Tuple) = true

#@ base/abstractarray.jl:1614-1614
_isdisjoint(as::Tuple{UInt}, bs::Tuple{}) = true

#@ base/abstractarray.jl:1615-1615
_isdisjoint(as::Tuple{UInt}, bs::Tuple{UInt}) = as[1] != bs[1]

#@ base/abstractarray.jl:1616-1616
_isdisjoint(as::Tuple{UInt}, bs::Tuple) = !(as[1] in bs)

#@ base/abstractarray.jl:1617-1617
_isdisjoint(as::Tuple, bs::Tuple{}) = true

#@ base/abstractarray.jl:1618-1618
_isdisjoint(as::Tuple, bs::Tuple{UInt}) = !(bs[1] in as)

#@ base/abstractarray.jl:1619-1619
_isdisjoint(as::Tuple, bs::Tuple) = !(as[1] in bs) && _isdisjoint(tail(as), bs)

#@ base/abstractarray.jl:1631-1631
dataids(A::AbstractArray) = (objectid(A),)

#@ base/abstractarray.jl:1632-1632
dataids(A::Memory) = (UInt(A.ptr),)

#@ base/abstractarray.jl:1633-1633
dataids(A::Array) = dataids(A.ref.mem)

#@ base/abstractarray.jl:1634-1634
dataids(::AbstractRange) = ()

#@ base/abstractarray.jl:1635-1635
dataids(x) = ()

#@ base/abstractarray.jl:1642-1642
get(A::AbstractArray, i::Integer, default) = checkbounds(Bool, A, i) ? A[i] : default

#@ base/abstractarray.jl:1643-1643
get(A::AbstractArray, I::Tuple{}, default) = checkbounds(Bool, A) ? A[] : default

#@ base/abstractarray.jl:1645-1645
get(f::Callable, A::AbstractArray, i::Integer) = checkbounds(Bool, A, i) ? A[i] : f()

#@ base/abstractarray.jl:1646-1646
get(f::Callable, A::AbstractArray, I::Tuple{}) = checkbounds(Bool, A) ? A[] : f()

#@ base/abstractarray.jl:1667-1667
get(A::AbstractArray, I::AbstractRange, default) = get!(similar(A, typeof(default), index_shape(I)), A, I, default)

#@ base/abstractarray.jl:1680-1680
replace_in_print_matrix(A::AbstractMatrix,i::Integer,j::Integer,s::AbstractString) = s

#@ base/abstractarray.jl:1681-1681
replace_in_print_matrix(A::AbstractVector,i::Integer,j::Integer,s::AbstractString) = s

#@ base/abstractarray.jl:1684-1684
eltypeof(x) = typeof(x)

#@ base/abstractarray.jl:1685-1685
eltypeof(x::AbstractArray) = eltype(x)

#@ base/abstractarray.jl:1687-1687
promote_eltypeof() = error()

#@ base/abstractarray.jl:1688-1688
promote_eltypeof(v1) = eltypeof(v1)

#@ base/abstractarray.jl:1689-1689
promote_eltypeof(v1, v2) = promote_type(eltypeof(v1), eltypeof(v2))

#@ base/abstractarray.jl:1690-1690
promote_eltypeof(v1, v2, vs...) = (@inline; afoldl(((::Type{T}, y) where {T}) -> promote_type(T, eltypeof(y)), promote_eltypeof(v1, v2), vs...))

#@ base/abstractarray.jl:1691-1691
promote_eltypeof(v1::T, vs::T...) where {T} = eltypeof(v1)

#@ base/abstractarray.jl:1694-1694
promote_eltype() = error()

#@ base/abstractarray.jl:1695-1695
promote_eltype(v1) = eltype(v1)

#@ base/abstractarray.jl:1696-1696
promote_eltype(v1, v2) = promote_type(eltype(v1), eltype(v2))

#@ base/abstractarray.jl:1697-1697
promote_eltype(v1, v2, vs...) = (@inline; afoldl(((::Type{T}, y) where {T}) -> promote_type(T, eltype(y)), promote_eltype(v1, v2), vs...))

#@ base/abstractarray.jl:1698-1698
promote_eltype(v1::T, vs::T...) where {T} = eltype(T)
