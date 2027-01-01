# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/abstractarray.jl:1480-1481
error_if_canonical_setindex(::IndexLinear, A::AbstractArray, ::Int) =
    throw(CanonicalIndexError("setindex!", typeof(A)))

#@ base/abstractarray.jl:1482-1483
error_if_canonical_setindex(::IndexCartesian, A::AbstractArray{T,N}, ::Vararg{Int,N}) where {T,N} =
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

#@ base/abstractarray.jl:1500-1503
function _setindex!(::IndexCartesian, A::AbstractArray{T,N}, v, I::Vararg{Int, N}) where {T,N}
    @_propagate_inbounds_meta
    setindex!(A, v, I...)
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

#@ base/abstractarray.jl:1644-1644
get(A::AbstractArray, I::Dims, default) = checkbounds(Bool, A, I...) ? A[I...] : default

#@ base/abstractarray.jl:1645-1645
get(f::Callable, A::AbstractArray, i::Integer) = checkbounds(Bool, A, i) ? A[i] : f()

#@ base/abstractarray.jl:1646-1646
get(f::Callable, A::AbstractArray, I::Tuple{}) = checkbounds(Bool, A) ? A[] : f()

#@ base/abstractarray.jl:1647-1647
get(f::Callable, A::AbstractArray, I::Dims) = checkbounds(Bool, A, I...) ? A[I...] : f()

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

#@ base/abstractarray.jl:1692-1692
promote_eltypeof(v1::AbstractArray{T}, vs::AbstractArray{T}...) where {T} = T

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

#@ base/abstractarray.jl:1699-1699
promote_eltype(v1::AbstractArray{T}, vs::AbstractArray{T}...) where {T} = T

#@ base/abstractarray.jl:1702-1702
_cat(catdim::Int) = Vector{Any}()

#@ base/abstractarray.jl:1704-1704
typed_vcat(::Type{T}) where {T} = Vector{T}()

#@ base/abstractarray.jl:1705-1705
typed_hcat(::Type{T}) where {T} = Vector{T}()

#@ base/abstractarray.jl:1708-1708
vcat(X::T...) where {T}         = T[ X[i] for i=eachindex(X) ]

#@ base/abstractarray.jl:1709-1709
vcat(X::T...) where {T<:Number} = T[ X[i] for i=eachindex(X) ]

#@ base/abstractarray.jl:1710-1710
hcat(X::T...) where {T}         = T[ X[j] for _=1:1, j=eachindex(X) ]

#@ base/abstractarray.jl:1711-1711
hcat(X::T...) where {T<:Number} = T[ X[j] for _=1:1, j=eachindex(X) ]

#@ base/abstractarray.jl:1713-1717
function vcat(X::Number...)
    a = Vector{promote_typeof(X...)}(undef, length(X))
    hvncat_fill!(a, false, X)
    return a
end

#@ base/abstractarray.jl:1719-1723
function hcat(X::Number...)
    a = Matrix{promote_typeof(X...)}(undef, 1, length(X))
    hvncat_fill!(a, false, X)
    return a
end

#@ base/abstractarray.jl:1725-1729
function typed_vcat(::Type{T}, X::Number...) where {T}
    a = Vector{T}(undef, length(X))
    hvncat_fill!(a, false, X)
    return a
end

#@ base/abstractarray.jl:1731-1735
function typed_hcat(::Type{T}, X::Number...) where {T}
    a = Matrix{T}(undef, 1, length(X))
    hvncat_fill!(a, false, X)
    return a
end

#@ base/abstractarray.jl:1737-1737
vcat(V::AbstractVector...) = typed_vcat(promote_eltype(V...), V...)

#@ base/abstractarray.jl:1738-1738
vcat(V::AbstractVector{T}...) where {T} = typed_vcat(T, V...)

#@ base/abstractarray.jl:1743-1743
AbstractVecOrTuple{T} = Union{AbstractVector{<:T}, Tuple{Vararg{T}}}

#@ base/abstractarray.jl:1745-1745
_typed_vcat_similar(V, ::Type{T}, n) where T = similar(first(V), T, n)

#@ base/abstractarray.jl:1759-1759
typed_hcat(::Type{T}, A::AbstractVecOrMat...) where {T} = _typed_hcat(T, A)

#@ base/abstractarray.jl:1763-1766
typed_hcat(::AbstractArray, other...) = throw(ArgumentError("It is unclear whether you \
    intend to perform an indexing operation or typed concatenation. If you intend to \
    perform indexing (v[1 + 2]), adjust spacing or insert missing operator to clarify. \
    If you intend to perform typed concatenation (T[1 2]), ensure that T is a type."))

#@ base/abstractarray.jl:1769-1769
hcat(A::AbstractVecOrMat...) = typed_hcat(promote_eltype(A...), A...)

#@ base/abstractarray.jl:1770-1770
hcat(A::AbstractVecOrMat{T}...) where {T} = typed_hcat(T, A...)

#@ base/abstractarray.jl:1802-1802
vcat(A::AbstractVecOrMat...) = typed_vcat(promote_eltype(A...), A...)

#@ base/abstractarray.jl:1803-1803
vcat(A::AbstractVecOrMat{T}...) where {T} = typed_vcat(T, A...)

#@ base/abstractarray.jl:1820-1820
typed_vcat(::Type{T}, A::AbstractVecOrMat...) where {T} = _typed_vcat(T, A)

#@ base/abstractarray.jl:1822-1823
reduce(::typeof(vcat), A::AbstractVector{<:AbstractVecOrMat}) =
    _typed_vcat(mapreduce(eltype, promote_type, A), A)

#@ base/abstractarray.jl:1825-1826
reduce(::typeof(hcat), A::AbstractVector{<:AbstractVecOrMat}) =
    _typed_hcat(mapreduce(eltype, promote_type, A), A)

#@ base/abstractarray.jl:1831-1831
cat_size(A) = (1,)

#@ base/abstractarray.jl:1832-1832
cat_size(A::AbstractArray) = size(A)
