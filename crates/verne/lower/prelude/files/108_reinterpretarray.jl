# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/reinterpretarray.jl:188-188
reinterpret(::typeof(reshape), ::Type{T}, a::AbstractArray) where {T} = ReinterpretArray{T}(reshape, a)

#@ base/reinterpretarray.jl:225-230
@inline function _checked_strides(byte_strides::Tuple, els::Integer)
    drs = map(i -> divrem(i, els), byte_strides)
    all(i->iszero(i[2]), drs) ||
        throw(ArgumentError("Parent's strides could not be exactly divided!"))
    map(first, drs)
end

#@ base/reinterpretarray.jl:260-260
struct IndexSCartesian2{K} <: IndexStyle end   # K = aligned_sizeof(S) ÷ aligned_sizeof(T), a static-sized 2d cartesian iterator

#@ base/reinterpretarray.jl:273-273
IndexStyle(::IndexSCartesian2{K}, ::IndexSCartesian2{K}) where {K} = IndexSCartesian2{K}()

#@ base/reinterpretarray.jl:275-278
struct SCartesianIndex2{K}   # can't make <:AbstractCartesianIndex without N, and 2 would be a bit misleading
    i::Int
    j::Int
end

#@ base/reinterpretarray.jl:279-279
to_index(i::SCartesianIndex2) = i

#@ base/reinterpretarray.jl:280-281
nextind(::AbstractArray, i::SCartesianIndex2{K}) where {K} =
    i.i < K ? SCartesianIndex2{K}(i.i + 1, i.j) : SCartesianIndex2{K}(1, i.j + 1)

#@ base/reinterpretarray.jl:282-283
prevind(::AbstractArray, i::SCartesianIndex2{K}) where {K} =
    i.i > 1 ? SCartesianIndex2{K}(i.i - 1, i.j) : SCartesianIndex2{K}(K, i.j - 1)

#@ base/reinterpretarray.jl:285-287
struct SCartesianIndices2{K,R<:AbstractUnitRange{Int}} <: AbstractMatrix{SCartesianIndex2{K}}
    indices2::R
end

#@ base/reinterpretarray.jl:288-288
SCartesianIndices2{K}(indices2::AbstractUnitRange{Int}) where {K} = (@assert K::Int > 1 "invalid index"; SCartesianIndices2{K,typeof(indices2)}(indices2))

#@ base/reinterpretarray.jl:291-296
@inline function eachindex(style::IndexSCartesian2{K}, A::AbstractArray, B::AbstractArray...) where {K}
    iter = eachindex(style, A)
    itersBs = map(C->eachindex(style, C), B)
    all(==(iter), itersBs) || throw_eachindex_mismatch_indices("axes", axes(A), map(axes, B)...)
    return iter
end

#@ base/reinterpretarray.jl:298-298
size(iter::SCartesianIndices2{K}) where K = (K, length(iter.indices2))

#@ base/reinterpretarray.jl:299-299
axes(iter::SCartesianIndices2{K}) where K = (OneTo(K), iter.indices2)

#@ base/reinterpretarray.jl:301-301
first(iter::SCartesianIndices2{K}) where {K} = SCartesianIndex2{K}(1, first(iter.indices2))

#@ base/reinterpretarray.jl:302-302
last(iter::SCartesianIndices2{K}) where {K}  = SCartesianIndex2{K}(K, last(iter.indices2))

#@ base/reinterpretarray.jl:304-307
@inline function getindex(iter::SCartesianIndices2{K}, i::Int, j::Int) where {K}
    @boundscheck checkbounds(iter, i, j)
    return SCartesianIndex2{K}(i, iter.indices2[j])
end

#@ base/reinterpretarray.jl:309-314
function iterate(iter::SCartesianIndices2{K}) where {K}
    ret = iterate(iter.indices2)
    ret === nothing && return nothing
    item2, state2 = ret
    return SCartesianIndex2{K}(1, item2), (1, item2, state2)
end

#@ base/reinterpretarray.jl:316-325
function iterate(iter::SCartesianIndices2{K}, (state1, item2, state2)) where {K}
    if state1 < K
        item1 = state1 + 1
        return SCartesianIndex2{K}(item1, item2), (item1, item2, state2)
    end
    ret = iterate(iter.indices2, state2)
    ret === nothing && return nothing
    item2, state2 = ret
    return SCartesianIndex2{K}(1, item2), (1, item2, state2)
end

#@ base/reinterpretarray.jl:333-333
_maybe_reshape(::IndexSCartesian2, A::AbstractArray, I...) = _maybe_reshape(IndexCartesian(), A, I...)

#@ base/reinterpretarray.jl:337-340
function _getindex(::IndexSCartesian2, A::AbstractArray, I::Vararg{Int, N}) where {N}
    @_propagate_inbounds_meta
    _getindex(IndexCartesian(), A, I...)
end

#@ base/reinterpretarray.jl:341-344
function _setindex!(::IndexSCartesian2, A::AbstractArray, v, I::Vararg{Int, N}) where {N}
    @_propagate_inbounds_meta
    _setindex!(IndexCartesian(), A, v, I...)
end

#@ base/reinterpretarray.jl:347-350
function _getindex(style::IndexSCartesian2, A::AbstractArray, ind::SCartesianIndex2)
    @_propagate_inbounds_meta
    getindex(A, first(axes(A, 1)) + ind.i - 1, _scartesian2_trailing(style, A, ind)...)
end

#@ base/reinterpretarray.jl:352-355
function _setindex!(style::IndexSCartesian2, A::AbstractArray, v, ind::SCartesianIndex2)
    @_propagate_inbounds_meta
    setindex!(A, v, first(axes(A, 1)) + ind.i - 1, _scartesian2_trailing(style, A, ind)...)
end

#@ base/reinterpretarray.jl:359-363
@propagate_inbounds function _scartesian2_trailing(style::IndexSCartesian2, A::AbstractArray, ind::SCartesianIndex2)
    k = ind.j - first(eachindex(style, A).indices2)
    ax = tail(axes(A))
    return length(ax) == 1 ? (first(ax[1]) + k,) : Tuple(CartesianIndices(ax)[k + 1])
end

#@ base/reinterpretarray.jl:365-365
eachindex(style::IndexSCartesian2, A::AbstractArray) = eachindex(style, parent(A))

#@ base/reinterpretarray.jl:425-425
check_ptr_indexable(a::ReshapedArray) = check_ptr_indexable(parent(a))

#@ base/reinterpretarray.jl:427-427
check_ptr_indexable(a::Union{Array, Memory}) = true

#@ base/reinterpretarray.jl:428-428
check_ptr_indexable(a::AbstractArray) = false

#@ base/reinterpretarray.jl:469-471
function _is_scalar_reinterpret_applicable(T, S)
    isprimitivetype(S) && isprimitivetype(T) && Core.bitsizeof(T) === Core.bitsizeof(S)
end

#@ base/reinterpretarray.jl:736-739
struct PaddingError <: Exception
    S::Type
    T::Type
end

#@ base/reinterpretarray.jl:750-758
function non_padding_bytes(T::DataType)::Memory{Bool}
    # @assert isbitstype(T)
    has_bit_padding(T) && throw(ArgumentError(LazyString("type `", T,
        "` contains non-byte-aligned primitive fields, so its padding bytes are not defined")))
    used = Memory{Bool}(undef, aligned_sizeof(T))
    fill!(used, false)
    fill_nonpadding_bytes!(T, 0, used)
    used
end

#@ base/reinterpretarray.jl:759-771
function fill_nonpadding_bytes!(T::DataType, offset::Int, used::Memory{Bool})
    if isprimitivetype(T)
        # sizeof rounds the value bytes up to a multiple of the alignment, so the
        # bytes past them are padding
        for i in 1:cld(Core.bitsizeof(T), 8)
            used[i + offset] = true
        end
    else
        for i in 1:fieldcount(T)
            fill_nonpadding_bytes!(fieldtype(T, i), offset + Int(fieldoffset(T, i)), used)
        end
    end
end

#@ base/reinterpretarray.jl:775-813
@assume_effects :foldable function array_subpadding(S, T)
    # Fast path: if every byte of `T` is a non-padding byte, any byte can be
    # read. This also covers zero-size `T`.
    if ispacked(T)
        return true
    end
    # `T` has at least one padding byte here. If `S` has none, the byte cycle
    # below visits every byte of `T`, so some readable byte of `S` must land on
    # padding in `T`. This also covers zero-size `S`.
    if ispacked(S)
        return false
    end
    s_used, t_used = non_padding_bytes(S), non_padding_bytes(T)
    # zero-size T and S are unreachable here (handled by the fast paths above);
    # these guards only keep the loop below well-defined
    isempty(t_used) && return true
    isempty(s_used) && return false
    s_n, t_n = length(s_used), length(t_used)
    s_i, t_i = 1, 1
    while true
        # If a byte can be read in S, but is padding in T, return false
        if s_used[s_i] && !t_used[t_i]
            return false
        end
        # Advance the indexes with wrapping around
        s_i += 1
        if s_i > s_n
            s_i = 1
        end
        t_i += 1
        if t_i > t_n
            t_i = 1
        end
        # We made it back to the start
        if isone(s_i) && isone(t_i)
            return true
        end
    end
end

#@ base/reinterpretarray.jl:815-817
@assume_effects :foldable function struct_subpadding(Out, In)
    non_padding_bytes(Out) == non_padding_bytes(In)
end

#@ base/reinterpretarray.jl:819-825
@assume_effects :foldable function packedsize(T)
    if !datatype_haspadding(T)
        sizeof(T)
    else
        count(non_padding_bytes(T))
    end
end

#@ base/reinterpretarray.jl:827-829
@assume_effects :foldable function ispacked(T)
    !datatype_haspadding(T)
end

#@ base/reinterpretarray.jl:831-840
@assume_effects :foldable function has_bit_padding(::Type{T}) where T
    if isprimitivetype(T)
        return Core.bitsizeof(T) % 8 != 0
    end
    T isa Union && return any(has_bit_padding, uniontypes(T))
    for i in 1:fieldcount(T)
        has_bit_padding(fieldtype(T, i)) && return true
    end
    return false
end

#@ base/reinterpretarray.jl:842-860
function _copytopacked!(ptr_out::Ptr{Out}, ptr_in::Ptr{In}) where {Out, In}
    if isprimitivetype(In)
        memcpy(ptr_out, ptr_in, packedsize(In))
        return
    end
    writeoffset = 0
    for i ∈ 1:fieldcount(In)
        readoffset = fieldoffset(In, i)
        fT = fieldtype(In, i)
        if ispacked(fT)
            readsize = sizeof(fT)
            memcpy(ptr_out + writeoffset, ptr_in + readoffset, readsize)
            writeoffset += readsize
        else # nested padded type
            _copytopacked!(ptr_out + writeoffset, Ptr{fT}(ptr_in + readoffset))
            writeoffset += packedsize(fT)
        end
    end
end
