# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/reshapedarray.jl:251-251
@inline ind2sub_rs(ax, szs, i) = _ind2sub_rs(ax, szs, i - 1)

#@ base/reshapedarray.jl:252-252
@inline _ind2sub_rs(ax, ::Tuple{}, ind) = (ind + first(ax[end]),)

#@ base/reshapedarray.jl:253-256
@inline function _ind2sub_rs(ax, szs, ind)
    d, r = divrem(ind, szs[1])
    (r + first(ax[1]), _ind2sub_rs(tail(ax), tail(szs), d)...)
end

#@ base/reshapedarray.jl:257-257
offset_if_vec(i::Integer, axs::Tuple{<:AbstractUnitRange}) = i + first(axs[1]) - 1

#@ base/reshapedarray.jl:258-258
offset_if_vec(i::Integer, axs::Tuple) = i

#@ base/reshapedarray.jl:266-272
@inline function isassigned(A::ReshapedArray{T,N}, indices::Vararg{Int, N}) where {T,N}
    @boundscheck checkbounds(Bool, A, indices...) || return false
    axp = axes(A.parent)
    i = offset_if_vec(_sub2ind(size(A), indices...), axp)
    I = ind2sub_rs(axp, A.mi, i)
    @inbounds isassigned(A.parent, I...)
end

#@ base/reshapedarray.jl:280-283
@inline function getindex(A::ReshapedArray{T,N}, indices::Vararg{Int,N}) where {T,N}
    @boundscheck checkbounds(A, indices...)
    _unsafe_getindex(A, indices...)
end

#@ base/reshapedarray.jl:284-288
@inline function getindex(A::ReshapedArray, index::ReshapedIndex)
    @boundscheck checkbounds(parent(A), index.parentindex)
    @inbounds ret = parent(A)[index.parentindex]
    ret
end

#@ base/reshapedarray.jl:290-295
@inline function _unsafe_getindex(A::ReshapedArray{T,N}, indices::Vararg{Int,N}) where {T,N}
    axp = axes(A.parent)
    i = offset_if_vec(_sub2ind(size(A), indices...), axp)
    I = ind2sub_rs(axp, A.mi, i)
    _unsafe_getindex_rs(parent(A), I)
end

#@ base/reshapedarray.jl:296-296
@inline _unsafe_getindex_rs(A, i::Integer) = (@inbounds ret = A[i]; ret)

#@ base/reshapedarray.jl:297-297
@inline _unsafe_getindex_rs(A, I) = (@inbounds ret = A[I...]; ret)

#@ base/reshapedarray.jl:305-308
@inline function setindex!(A::ReshapedArray{T,N}, val, indices::Vararg{Int,N}) where {T,N}
    @boundscheck checkbounds(A, indices...)
    _unsafe_setindex!(A, val, indices...)
end

#@ base/reshapedarray.jl:309-313
@inline function setindex!(A::ReshapedArray, val, index::ReshapedIndex)
    @boundscheck checkbounds(parent(A), index.parentindex)
    @inbounds parent(A)[index.parentindex] = val
    val
end

#@ base/reshapedarray.jl:315-320
@inline function _unsafe_setindex!(A::ReshapedArray{T,N}, val, indices::Vararg{Int,N}) where {T,N}
    axp = axes(A.parent)
    i = offset_if_vec(_sub2ind(size(A), indices...), axp)
    @inbounds parent(A)[ind2sub_rs(axes(A.parent), A.mi, i)...] = val
    val
end

#@ base/reshapedarray.jl:328-328
@noinline _rs_setindex!_err() = error("indexed assignment fails for a reshaped range; consider calling collect")

#@ base/reshapedarray.jl:330-330
cconvert(::Type{Ptr{T}}, a::ReshapedArray{T}) where {T} = cconvert(Ptr{T}, parent(a))

#@ base/reshapedarray.jl:331-331
unsafe_convert(::Type{Ptr{T}}, a::ReshapedArray{T}) where {T} = unsafe_convert(Ptr{T}, a.parent)

#@ base/reshapedarray.jl:358-361
struct OffsetCConvert{T, C}
    byte_offset::Int
    cconv_parent::C
end

#@ base/reshapedarray.jl:364-370
function _offset_cconvert(::Type{Ptr{T}}, byte_offset::Int, cconv_parent::OffsetCConvert{T}) where {T}
    _offset_cconvert(
        Ptr{T},
        cconv_parent.byte_offset + byte_offset,
        cconv_parent.cconv_parent,
    )
end

#@ base/reshapedarray.jl:371-376
function _offset_cconvert(::Type{Ptr{T}}, byte_offset::Int, cconv_parent::C) where {T,C}
    OffsetCConvert{T,C}(
        byte_offset,
        cconv_parent,
    )
end

#@ base/reshapedarray.jl:378-380
function unsafe_convert(::Type{Ptr{S}}, c::OffsetCConvert{T}) where {S, T}
    Ptr{S}(unsafe_convert(Ptr{T}, c.cconv_parent) + c.byte_offset)
end

#@ base/reshapedarray.jl:397-397
_checkcontiguous(::Type{Bool}, A::AbstractArray) = false

#@ base/reshapedarray.jl:400-400
_checkcontiguous(::Type{Bool}, A::DenseArray) = true

#@ base/reshapedarray.jl:401-401
_checkcontiguous(::Type{Bool}, A::ReshapedArray) = _checkcontiguous(Bool, parent(A))

#@ base/reshapedarray.jl:404-411
function strides(a::ReshapedArray)
    _checkcontiguous(Bool, a) && return size_to_strides(1, size(a)...)
    apsz::Dims = size(a.parent)
    apst::Dims = strides(a.parent)
    msz, mst, n = merge_adjacent_dim(apsz, apst) # Try to perform "lazy" reshape
    n == ndims(a.parent) && return size_to_strides(mst, size(a)...) # Parent is stridevector like
    return _reshaped_strides(size(a), 1, msz, mst, n, apsz, apst)
end

#@ base/reshapedarray.jl:413-416
function _reshaped_strides(::Dims{0}, reshaped::Int, msz::Int, ::Int, ::Int, ::Dims, ::Dims)
    reshaped == msz && return ()
    throw(ArgumentError("Input is not strided."))
end

#@ base/reshapedarray.jl:417-426
function _reshaped_strides(sz::Dims, reshaped::Int, msz::Int, mst::Int, n::Int, apsz::Dims, apst::Dims)
    st = reshaped * mst
    reshaped = reshaped * sz[1]
    if length(sz) > 1 && reshaped == msz && sz[2] != 1
        msz, mst, n = merge_adjacent_dim(apsz, apst, n + 1)
        reshaped = 1
    end
    sts = _reshaped_strides(tail(sz), reshaped, msz, mst, n, apsz, apst)
    return (st, sts...)
end

#@ base/reshapedarray.jl:428-428
merge_adjacent_dim(::Dims{0}, ::Dims{0}) = 1, 1, 0

#@ base/reshapedarray.jl:429-429
merge_adjacent_dim(apsz::Dims{1}, apst::Dims{1}) = apsz[1], apst[1], 1

#@ base/reshapedarray.jl:430-444
function merge_adjacent_dim(apsz::Dims{N}, apst::Dims{N}, n::Int = 1) where {N}
    sz, st = apsz[n], apst[n]
    while n < N
        szₙ, stₙ = apsz[n+1], apst[n+1]
        if sz == 1
            sz, st = szₙ, stₙ
        elseif stₙ == st * sz || szₙ == 1
            sz *= szₙ
        else
            break
        end
        n += 1
    end
    return sz, st, n
end

#@ base/reshapedarray.jl:446-446
map(f, R::ReshapedArray) = reshape(map(f, parent(R)), size(R))

#@ base/reshapedarray.jl:448-448
iterate(R::ReshapedArray) = iterate(parent(R))

#@ base/reshapedarray.jl:449-449
iterate(R::ReshapedArray, state) = iterate(parent(R), state)

#@ base/reshapedarray.jl:451-451
mapfoldl_impl(f, op, nt, R::ReshapedArray) = mapfoldl_impl(f, op, nt, parent(R))

#@ base/reshapedarray.jl:452-452
mapfoldr_impl(f, op, nt, R::ReshapedArray) = mapfoldr_impl(f, op, nt, parent(R))

#@ base/reshapedarray.jl:454-454
in(x, R::ReshapedArray) = in(x, parent(R))
