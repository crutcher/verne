# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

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

#@ base/abstractarray.jl:2166-2166
@constprop :aggressive _cat(catdims, A::AbstractArray{T}...) where {T} = _cat_t(catdims, T, A...)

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

#@ base/abstractarray.jl:2239-2239
hvcat(rows::Tuple{Vararg{Int}}, xs::AbstractArray...) = typed_hvcat(promote_eltype(xs...), rows, xs...)

#@ base/abstractarray.jl:2240-2240
hvcat(rows::Tuple{Vararg{Int}}, xs::AbstractArray{T}...) where {T} = typed_hvcat(T, rows, xs...)

#@ base/abstractarray.jl:2242-2242
rows_to_dimshape(rows::Tuple{Vararg{Int}}) = all(==(rows[1]), rows) ? (length(rows), rows[1]) : (rows, (sum(rows),))

#@ base/abstractarray.jl:2245-2245
hvcat(rows::Tuple{Vararg{Int}}) = []

#@ base/abstractarray.jl:2246-2246
typed_hvcat(::Type{T}, rows::Tuple{Vararg{Int}}) where {T} = Vector{T}()

#@ base/abstractarray.jl:2248-2267
function hvcat(rows::Tuple{Vararg{Int}}, xs::T...) where T<:Number
    nr = length(rows)
    nc = rows[1]

    a = Matrix{T}(undef, nr, nc)
    if length(a) != length(xs)
        throw(ArgumentError("argument count does not match specified shape (expected $(length(a)), got $(length(xs)))"))
    end
    k = 1
    @inbounds for i=1:nr
        if nc != rows[i]
            throw(DimensionMismatch("row $(i) has mismatched number of columns (expected $nc, got $(rows[i]))"))
        end
        for j=1:nc
            a[i,j] = xs[k]
            k += 1
        end
    end
    a
end

#@ base/abstractarray.jl:2269-2269
hvcat(rows::Tuple{Vararg{Int}}, xs::Number...) = typed_hvcat(promote_typeof(xs...), rows, xs...)

#@ base/abstractarray.jl:2270-2270
hvcat(rows::Tuple{Vararg{Int}}, xs...) = typed_hvcat(promote_eltypeof(xs...), rows, xs...)

#@ base/abstractarray.jl:2274-2285
function typed_hvcat(::Type{T}, rows::Tuple{Vararg{Int}}, xs::Number...) where T
    nr = length(rows)
    nc = rows[1]
    for i = 2:nr
        if nc != rows[i]
            throw(DimensionMismatch("row $(i) has mismatched number of columns (expected $nc, got $(rows[i]))"))
        end
    end
    a = Matrix{T}(undef, nr, nc)
    hvncat_fill!(a, true, xs)
    return a
end

#@ base/abstractarray.jl:2287-2287
typed_hvcat(::Type{T}, rows::Tuple{Vararg{Int}}, as...) where T = typed_hvncat(T, rows_to_dimshape(rows), true, as...)

#@ base/abstractarray.jl:2376-2376
hvncat(dimsshape::Tuple, row_first::Bool, xs...) = _hvncat(dimsshape, row_first, xs...)

#@ base/abstractarray.jl:2377-2377
hvncat(dim::Int, xs...) = _hvncat(dim, true, xs...)

#@ base/abstractarray.jl:2379-2379
_hvncat(dimsshape::Union{Tuple, Int}, row_first::Bool) = _typed_hvncat(Any, dimsshape, row_first)

#@ base/abstractarray.jl:2380-2380
_hvncat(dimsshape::Union{Tuple, Int}, row_first::Bool, xs...) = _typed_hvncat(promote_eltypeof(xs...), dimsshape, row_first, xs...)

#@ base/abstractarray.jl:2381-2381
_hvncat(dimsshape::Union{Tuple, Int}, row_first::Bool, xs::T...) where T<:Number = _typed_hvncat(T, dimsshape, row_first, xs...)

#@ base/abstractarray.jl:2382-2382
_hvncat(dimsshape::Union{Tuple, Int}, row_first::Bool, xs::Number...) = _typed_hvncat(promote_typeof(xs...), dimsshape, row_first, xs...)

#@ base/abstractarray.jl:2383-2383
_hvncat(dimsshape::Union{Tuple, Int}, row_first::Bool, xs::AbstractArray...) = _typed_hvncat(promote_eltype(xs...), dimsshape, row_first, xs...)

#@ base/abstractarray.jl:2384-2384
_hvncat(dimsshape::Union{Tuple, Int}, row_first::Bool, xs::AbstractArray{T}...) where T = _typed_hvncat(T, dimsshape, row_first, xs...)

#@ base/abstractarray.jl:2387-2387
typed_hvncat(T::Type, dimsshape::Tuple, row_first::Bool, xs...) = _typed_hvncat(T, dimsshape, row_first, xs...)

#@ base/abstractarray.jl:2388-2388
typed_hvncat(T::Type, dim::Int, xs...) = _typed_hvncat(T, Val(dim), xs...)

#@ base/abstractarray.jl:2392-2392
_typed_hvncat(::Type, ::Val{0}) = _typed_hvncat_0d_only_one()

#@ base/abstractarray.jl:2393-2393
_typed_hvncat(T::Type, ::Val{0}, x) = fill(convert(T, x))

#@ base/abstractarray.jl:2394-2394
_typed_hvncat(T::Type, ::Val{0}, x::Number) = fill(convert(T, x))

#@ base/abstractarray.jl:2395-2395
_typed_hvncat(T::Type, ::Val{0}, x::AbstractArray) = convert.(T, x)

#@ base/abstractarray.jl:2396-2396
_typed_hvncat(::Type, ::Val{0}, ::Any...) = _typed_hvncat_0d_only_one()

#@ base/abstractarray.jl:2397-2397
_typed_hvncat(::Type, ::Val{0}, ::Number...) = _typed_hvncat_0d_only_one()

#@ base/abstractarray.jl:2398-2398
_typed_hvncat(::Type, ::Val{0}, ::AbstractArray...) = _typed_hvncat_0d_only_one()

#@ base/abstractarray.jl:2400-2401
_typed_hvncat_0d_only_one() =
    throw(ArgumentError("a 0-dimensional array may only contain exactly one element"))

#@ base/abstractarray.jl:2404-2404
@constprop :aggressive _typed_hvncat(T::Type, dim::Int, ::Bool, xs...) = _typed_hvncat(T, Val(dim), xs...) # catches from _hvncat type promoters

#@ base/abstractarray.jl:2406-2410
function _typed_hvncat(::Type{T}, ::Val{N}) where {T, N}
    N < 0 &&
        throw(ArgumentError("concatenation dimension must be non-negative"))
    return Array{T, N}(undef, ntuple(Returns(0), Val(N)))
end
