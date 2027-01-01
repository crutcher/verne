# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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

#@ base/abstractarray.jl:1745-1745
_typed_vcat_similar(V, ::Type{T}, n) where T = similar(first(V), T, n)

#@ base/abstractarray.jl:1763-1766
typed_hcat(::AbstractArray, other...) = throw(ArgumentError("It is unclear whether you \
    intend to perform an indexing operation or typed concatenation. If you intend to \
    perform indexing (v[1 + 2]), adjust spacing or insert missing operator to clarify. \
    If you intend to perform typed concatenation (T[1 2]), ensure that T is a type."))

#@ base/abstractarray.jl:1831-1831
cat_size(A) = (1,)

#@ base/abstractarray.jl:1832-1832
cat_size(A::AbstractArray) = size(A)

#@ base/abstractarray.jl:1833-1833
cat_size(A, d) = 1

#@ base/abstractarray.jl:1834-1834
cat_size(A::AbstractArray, d) = size(A, d)

#@ base/abstractarray.jl:1836-1836
cat_length(::Any) = 1

#@ base/abstractarray.jl:1837-1837
cat_length(a::AbstractArray) = length(a)

#@ base/abstractarray.jl:1839-1839
cat_ndims(a) = 0

#@ base/abstractarray.jl:1840-1840
cat_ndims(a::AbstractArray) = ndims(a)

#@ base/abstractarray.jl:1842-1842
cat_indices(A, d) = OneTo(1)

#@ base/abstractarray.jl:1843-1843
cat_indices(A::AbstractArray, d) = axes(A, d)

#@ base/abstractarray.jl:1845-1845
cat_similar(A, ::Type{T}, shape::Tuple) where T = Array{T}(undef, shape)

#@ base/abstractarray.jl:1846-1846
cat_similar(A, ::Type{T}, shape::Vector) where T = Array{T}(undef, shape...)

#@ base/abstractarray.jl:1847-1847
cat_similar(A::Array, ::Type{T}, shape::Tuple) where T = Array{T}(undef, shape)

#@ base/abstractarray.jl:1848-1848
cat_similar(A::Array, ::Type{T}, shape::Vector) where T = Array{T}(undef, shape...)

#@ base/abstractarray.jl:1849-1849
cat_similar(A::AbstractArray, T::Type, shape::Tuple) = similar(A, T, shape)

#@ base/abstractarray.jl:1850-1850
cat_similar(A::AbstractArray, T::Type, shape::Vector) = similar(A, T, shape...)

#@ base/abstractarray.jl:1854-1860
function cat_shape(dims, shapes::Tuple)
    out_shape = ()
    for s in shapes
        out_shape = _cshp(1, dims, out_shape, s)
    end
    return out_shape
end

#@ base/abstractarray.jl:1862-1862
cat_size_shape(dims) = ntuple(Returns(0), Val(length(dims)))

#@ base/abstractarray.jl:1863-1863
@inline cat_size_shape(dims, X, tail...) = _cat_size_shape(dims, _cshp(1, dims, (), cat_size(X)), tail...)

#@ base/abstractarray.jl:1864-1864
_cat_size_shape(dims, shape) = shape

#@ base/abstractarray.jl:1865-1865
@inline _cat_size_shape(dims, shape, X, tail...) = _cat_size_shape(dims, _cshp(1, dims, shape, cat_size(X)), tail...)

#@ base/abstractarray.jl:1867-1867
_cshp(ndim::Int, ::Tuple{}, ::Tuple{}, ::Tuple{}) = ()

#@ base/abstractarray.jl:1868-1868
_cshp(ndim::Int, ::Tuple{}, ::Tuple{}, nshape) = nshape

#@ base/abstractarray.jl:1869-1869
_cshp(ndim::Int, dims, ::Tuple{}, ::Tuple{}) = ntuple(Returns(1), Val(length(dims)))

#@ base/abstractarray.jl:1870-1871
@inline _cshp(ndim::Int, dims, shape, ::Tuple{}) =
    (shape[1] + dims[1], _cshp(ndim + 1, tail(dims), tail(shape), ())...)

#@ base/abstractarray.jl:1872-1873
@inline _cshp(ndim::Int, dims, ::Tuple{}, nshape) =
    (nshape[1], _cshp(ndim + 1, tail(dims), (), tail(nshape))...)

#@ base/abstractarray.jl:1874-1877
@inline function _cshp(ndim::Int, ::Tuple{}, shape, ::Tuple{})
    _cs(ndim, shape[1], 1)
    (1, _cshp(ndim + 1, (), tail(shape), ())...)
end

#@ base/abstractarray.jl:1878-1881
@inline function _cshp(ndim::Int, ::Tuple{}, shape, nshape)
    next = _cs(ndim, shape[1], nshape[1])
    (next, _cshp(ndim + 1, (), tail(shape), tail(nshape))...)
end

#@ base/abstractarray.jl:1882-1887
@inline function _cshp(ndim::Int, dims, shape, nshape)
    a = shape[1]
    b = nshape[1]
    next = dims[1] ? a + b : _cs(ndim, a, b)
    (next, _cshp(ndim + 1, tail(dims), tail(shape), tail(nshape))...)
end

#@ base/abstractarray.jl:1889-1890
_cs(d, a, b) = (a == b ? a : throw(DimensionMismatch(
    "mismatch in dimension $d (expected $a got $b)")))

#@ base/abstractarray.jl:1892-1892
dims2cat(::Val{dims}) where dims = dims2cat(dims)

#@ base/abstractarray.jl:1893-1898
function dims2cat(dims)
    if any(≤(0), dims)
        throw(ArgumentError("All cat dimensions must be positive integers, but got $dims"))
    end
    ntuple(in(dims), maximum(dims))
end

#@ base/abstractarray.jl:1900-1900
_cat(dims, X...) = _cat_t(dims, promote_eltypeof(X...), X...)

#@ base/abstractarray.jl:1902-1910
@inline function _cat_t(dims, ::Type{T}, X...) where {T}
    catdims = dims2cat(dims)
    shape = cat_size_shape(catdims, X...)
    A = cat_similar(X[1], T, shape)
    if count(!iszero, catdims)::Int > 1
        fill!(A, zero(T))
    end
    return __cat(A, shape, catdims, X...)
end

#@ base/abstractarray.jl:1916-1916
__cat(A, shape, catdims, X...) = __cat_offset!(A, shape, catdims, ntuple(Returns(0), length(shape)), X...)

#@ base/abstractarray.jl:1918-1922
function __cat_offset!(A, shape, catdims, offsets, x, X...)
    # splitting the "work" on x from X... may reduce latency (fewer costly specializations)
    newoffsets = __cat_offset1!(A, shape, catdims, offsets, x)
    return __cat_offset!(A, shape, catdims, newoffsets, X...)
end

#@ base/abstractarray.jl:1923-1923
__cat_offset!(A, shape, catdims, offsets) = A

#@ base/abstractarray.jl:1925-1934
function __cat_offset1!(A, shape, catdims, offsets, x)
    inds = ntuple(length(offsets)) do i
        (i <= length(catdims) && catdims[i]) ? offsets[i] .+ cat_indices(x, i) : 1:shape[i]
    end
    _copy_or_fill!(A, inds, x)
    newoffsets = ntuple(length(offsets)) do i
        (i <= length(catdims) && catdims[i]) ? offsets[i] + cat_size(x, i) : offsets[i]
    end
    return newoffsets
end

#@ base/abstractarray.jl:1936-1936
_copy_or_fill!(A, inds, x) = fill!(view(A, inds...), x)

#@ base/abstractarray.jl:1937-1937
_copy_or_fill!(A, inds, x::AbstractArray) = (A[inds...] = x)

#@ base/abstractarray.jl:1998-1998
vcat(X...) = cat(X...; dims=Val(1))

#@ base/abstractarray.jl:2048-2048
hcat(X...) = cat(X...; dims=Val(2))

#@ base/abstractarray.jl:2050-2050
typed_vcat(::Type{T}, X...) where T = _cat_t(Val(1), T, X...)

#@ base/abstractarray.jl:2051-2051
typed_hcat(::Type{T}, X...) where T = _cat_t(Val(2), T, X...)

#@ base/abstractarray.jl:2170-2170
vcat(A::AbstractArray) = cat(A; dims=Val(1))

#@ base/abstractarray.jl:2171-2171
vcat(A::AbstractArray, B::AbstractArray) = cat(A, B; dims=Val(1))

#@ base/abstractarray.jl:2172-2172
vcat(A::AbstractArray...) = cat(A...; dims=Val(1))

#@ base/abstractarray.jl:2174-2174
hcat(A::AbstractArray) = cat(A; dims=Val(2))

#@ base/abstractarray.jl:2175-2175
hcat(A::AbstractArray, B::AbstractArray) = cat(A, B; dims=Val(2))

#@ base/abstractarray.jl:2176-2176
hcat(A::AbstractArray...) = cat(A...; dims=Val(2))

#@ base/abstractarray.jl:2179-2179
typed_vcat(T::Type, A::AbstractArray) = _cat_t(Val(1), T, A)

#@ base/abstractarray.jl:2180-2180
typed_vcat(T::Type, A::AbstractArray, B::AbstractArray) = _cat_t(Val(1), T, A, B)

#@ base/abstractarray.jl:2181-2181
typed_vcat(T::Type, A::AbstractArray...) = _cat_t(Val(1), T, A...)

#@ base/abstractarray.jl:2182-2182
typed_hcat(T::Type, A::AbstractArray) = _cat_t(Val(2), T, A)

#@ base/abstractarray.jl:2183-2183
typed_hcat(T::Type, A::AbstractArray, B::AbstractArray) = _cat_t(Val(2), T, A, B)

#@ base/abstractarray.jl:2184-2184
typed_hcat(T::Type, A::AbstractArray...) = _cat_t(Val(2), T, A...)

#@ base/abstractarray.jl:2189-2189
hvcat_rows(rows::Tuple...) = hvcat(map(length, rows), (rows...)...)

#@ base/abstractarray.jl:2190-2190
typed_hvcat_rows(T::Type, rows::Tuple...) = typed_hvcat(T, map(length, rows), (rows...)...)

#@ base/abstractarray.jl:2192-2199
function hvcat(nbc::Int, as...)
    # nbc = # of block columns
    n = length(as)
    mod(n,nbc) != 0 &&
        throw(ArgumentError("number of arrays $n is not a multiple of the requested number of block columns $nbc"))
    nbr = div(n,nbc)
    hvcat(ntuple(Returns(nbc), nbr), as...)
end

#@ base/abstractarray.jl:2376-2376
hvncat(dimsshape::Tuple, row_first::Bool, xs...) = _hvncat(dimsshape, row_first, xs...)

#@ base/abstractarray.jl:2377-2377
hvncat(dim::Int, xs...) = _hvncat(dim, true, xs...)

#@ base/abstractarray.jl:2379-2379
_hvncat(dimsshape::Union{Tuple, Int}, row_first::Bool) = _typed_hvncat(Any, dimsshape, row_first)
