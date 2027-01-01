# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/subarray.jl:3-3
abstract type AbstractCartesianIndex{N} end # This is a hacky forward declaration for CartesianIndex

#@ base/subarray.jl:4-4
const ViewIndex = Union{Real, AbstractArray}

#@ base/subarray.jl:5-5
const ScalarIndex = Real

#@ base/subarray.jl:14-24
struct SubArray{T,N,P,I,L} <: AbstractArray{T,N}
    parent::P
    indices::I
    offset1::Int       # for linear indexing and pointer, only valid when L==true
    stride1::Int       # used only for linear indexing
    function SubArray{T,N,P,I,L}(parent, indices, offset1, stride1) where {T,N,P,I,L}
        @inline
        check_parent_index_match(parent, indices)
        new(parent, indices, offset1, stride1)
    end
end

#@ base/subarray.jl:26-29
function SubArray(parent::AbstractArray, indices::Tuple)
    @inline
    SubArray(IndexStyle(viewindexing(indices), IndexStyle(parent)), parent, ensure_indexable(indices), index_dimsum(indices...))
end

#@ base/subarray.jl:30-33
function SubArray(::IndexCartesian, parent::P, indices::I, ::NTuple{N,Any}) where {P,I,N}
    @inline
    SubArray{eltype(P), N, P, I, false}(parent, indices, 0, 0)
end

#@ base/subarray.jl:34-38
function SubArray(::IndexLinear, parent::P, indices::I, ::NTuple{N,Any}) where {P,I,N}
    @inline
    offset1, stride1 = _compute_linear_layout(parent, indices)
    SubArray{eltype(P), N, P, I, true}(parent, indices, offset1, stride1)
end

#@ base/subarray.jl:40-44
function _compute_linear_layout(parent, indices)
    @inline
    stride1 = Int(compute_stride1(parent, indices))
    return Int(compute_offset1(parent, stride1, indices)), stride1
end

#@ base/subarray.jl:46-46
check_parent_index_match(parent, indices) = check_parent_index_match(parent, index_ndims(indices...))

#@ base/subarray.jl:47-47
check_parent_index_match(parent::AbstractArray{T,N}, ::NTuple{N, Bool}) where {T,N} = nothing

#@ base/subarray.jl:48-49
check_parent_index_match(parent, ::NTuple{N, Bool}) where {N} =
    throw(ArgumentError("number of indices ($N) must match the parent dimensionality ($(ndims(parent)))"))

#@ base/subarray.jl:52-52
viewindexing(I::Tuple{}) = IndexLinear()

#@ base/subarray.jl:54-54
viewindexing(I::Tuple{ScalarIndex, Vararg{Any}}) = (@inline; viewindexing(tail(I)))

#@ base/subarray.jl:56-56
viewindexing(I::Tuple{Slice, Slice, Vararg{Any}}) = (@inline; viewindexing(tail(I)))

#@ base/subarray.jl:58-58
viewindexing(I::Tuple{Slice, AbstractUnitRange, Vararg{ScalarIndex}}) = IndexLinear()

#@ base/subarray.jl:59-59
viewindexing(I::Tuple{Slice, Slice, Vararg{ScalarIndex}}) = IndexLinear() # disambiguate

#@ base/subarray.jl:63-63
viewindexing(I::Tuple{AbstractRange{<:ScalarIndex}, Vararg{ScalarIndex}}) = IndexLinear()

#@ base/subarray.jl:65-65
viewindexing(I::Tuple{Vararg{Any}}) = IndexCartesian()

#@ base/subarray.jl:67-67
viewindexing(I::Tuple{AbstractArray, Vararg{Any}}) = IndexCartesian()

#@ base/subarray.jl:70-70
size(V::SubArray) = (@inline; map(length, axes(V)))

#@ base/subarray.jl:72-72
similar(V::SubArray, T::Type, dims::Dims) = similar(V.parent, T, dims)

#@ base/subarray.jl:73-73
similar(::Type{TA}, dims::Dims) where {T,N,P,TA<:SubArray{T,N,P}} = similar(P, dims)

#@ base/subarray.jl:75-75
sizeof(V::SubArray) = length(V) * sizeof(eltype(V))

#@ base/subarray.jl:76-76
sizeof(V::SubArray{<:Any,<:Any,<:Array}) = length(V) * elsize(V.parent)

#@ base/subarray.jl:78-84
function Base.copy(V::SubArray)
    v = V.parent[V.indices...]
    ndims(V) == 0 || return v
    x = similar(V) # ensure proper type of x
    x[] = v
    return x
end

#@ base/subarray.jl:86-86
parent(V::SubArray) = V.parent

#@ base/subarray.jl:87-87
parentindices(V::SubArray) = V.indices

#@ base/subarray.jl:107-107
function parentindices end

#@ base/subarray.jl:109-109
parentindices(a::AbstractArray) = map(oneto, size(a))

#@ base/subarray.jl:112-112
dataids(A::SubArray) = (dataids(A.parent)..., _splatmap(dataids, A.indices)...)

#@ base/subarray.jl:113-113
_splatmap(f, ::Tuple{}) = ()

#@ base/subarray.jl:114-114
_splatmap(f, t::Tuple) = (f(t[1])..., _splatmap(f, tail(t))...)

#@ base/subarray.jl:115-115
unaliascopy(A::SubArray) = typeof(A)(unaliascopy(A.parent), map(unaliascopy, A.indices), A.offset1, A.stride1)

#@ base/subarray.jl:119-131
function unaliascopy(V::SubArray{T,N,A,I,LD}) where {T,N,A<:Array,I<:Tuple{Vararg{Union{ScalarIndex,AbstractRange{<:ScalarIndex},Array{<:Union{ScalarIndex,AbstractCartesianIndex}}}}},LD}
    dest = Array{T}(undef, _trimmedshape(V.indices...))
    trimmedpind = _trimmedpind(V.indices...)
    vdest = trimmedpind isa Tuple{Vararg{Union{Slice,Colon}}} ? dest : view(dest, trimmedpind...)
    copyto!(vdest, view(V, _trimmedvind(V.indices...)...))
    indices = map(_trimmedindex, V.indices)
    if LD
        offset1, stride1 = _compute_linear_layout(dest, indices)
    else
        offset1, stride1 = 0, 0
    end
    SubArray{T,N,A,I,LD}(dest, indices, offset1, stride1)
end

#@ base/subarray.jl:133-133
_trimmedshape(::ScalarIndex, rest...) = (1, _trimmedshape(rest...)...)

#@ base/subarray.jl:134-134
_trimmedshape(i::AbstractRange, rest...) = (isempty(i) ? zero(eltype(i)) : maximum(i), _trimmedshape(rest...)...)

#@ base/subarray.jl:135-135
_trimmedshape(i::Union{UnitRange,StepRange,OneTo}, rest...) = (length(i), _trimmedshape(rest...)...)

#@ base/subarray.jl:136-136
_trimmedshape(i::AbstractArray{<:ScalarIndex}, rest...) = (length(i), _trimmedshape(rest...)...)

#@ base/subarray.jl:137-137
_trimmedshape(i::AbstractArray{<:AbstractCartesianIndex{0}}, rest...) = _trimmedshape(rest...)

#@ base/subarray.jl:138-138
_trimmedshape(i::AbstractArray{<:AbstractCartesianIndex{N}}, rest...) where {N} = (length(i), ntuple(Returns(1), Val(N - 1))..., _trimmedshape(rest...)...)

#@ base/subarray.jl:139-139
_trimmedshape() = ()

#@ base/subarray.jl:141-141
_trimmedpind(i, rest...) = (map(Returns(:), axes(i))..., _trimmedpind(rest...)...)

#@ base/subarray.jl:142-142
_trimmedpind(i::AbstractRange, rest...) = (i, _trimmedpind(rest...)...)

#@ base/subarray.jl:143-143
_trimmedpind(i::Union{UnitRange,StepRange,OneTo}, rest...) = ((:), _trimmedpind(rest...)...)

#@ base/subarray.jl:144-144
_trimmedpind(i::AbstractArray{<:AbstractCartesianIndex{0}}, rest...) = _trimmedpind(rest...)

#@ base/subarray.jl:145-145
_trimmedpind() = ()

#@ base/subarray.jl:146-146
_trimmedvind(i, rest...) = (map(Returns(:), axes(i))..., _trimmedvind(rest...)...)

#@ base/subarray.jl:147-147
_trimmedvind(i::AbstractArray{<:AbstractCartesianIndex{0}}, rest...) = (map(first, axes(i))..., _trimmedvind(rest...)...)

#@ base/subarray.jl:148-148
_trimmedvind() = ()

#@ base/subarray.jl:150-150
_trimmedindex(i::ScalarIndex) = oftype(i, 1)

#@ base/subarray.jl:151-151
_trimmedindex(i::AbstractRange) = i

#@ base/subarray.jl:152-152
_trimmedindex(i::Union{UnitRange,StepRange,OneTo}) = oftype(i, oneto(length(i)))

#@ base/subarray.jl:153-153
_trimmedindex(i::AbstractArray{<:ScalarIndex}) = oftype(i, reshape(eachindex(IndexLinear(), i), axes(i)))

#@ base/subarray.jl:154-154
_trimmedindex(i::AbstractArray{<:AbstractCartesianIndex{0}}) = oftype(i, copy(i))

#@ base/subarray.jl:155-159
function _trimmedindex(i::AbstractArray{<:AbstractCartesianIndex{N}}) where {N}
    padding = ntuple(Returns(1), Val(N - 1))
    ax1 = eachindex(IndexLinear(), i)
    return oftype(i, reshape(CartesianIndices((ax1, padding...)), axes(i)))
end

#@ base/subarray.jl:165-165
_maybe_reshape_parent(A::AbstractArray, ::NTuple{1, Bool}) = reshape(A, Val(1))

#@ base/subarray.jl:166-166
_maybe_reshape_parent(A::AbstractArray{<:Any,1}, ::NTuple{1, Bool}) = reshape(A, Val(1))

#@ base/subarray.jl:167-167
_maybe_reshape_parent(A::AbstractArray{<:Any,N}, ::NTuple{N, Bool}) where {N} = A

#@ base/subarray.jl:168-168
_maybe_reshape_parent(A::AbstractArray, ::NTuple{N, Bool}) where {N} = reshape(A, Val(N))

#@ base/subarray.jl:170-170
rm_singleton_indices(ndims::Tuple, J1, Js...) = (J1, rm_singleton_indices(IteratorsMD._splitrest(ndims, index_ndims(J1)), Js...)...)

#@ base/subarray.jl:171-171
rm_singleton_indices(::Tuple{}, ::ScalarIndex, Js...) = rm_singleton_indices((), Js...)

#@ base/subarray.jl:172-172
rm_singleton_indices(::Tuple) = ()

#@ base/subarray.jl:221-227
function view(A::AbstractArray, I::Vararg{Any,M}) where {M}
    @inline
    J = map(i->unalias(A,i), to_indices(A, I))
    @boundscheck checkbounds(A, J...)
    J′ = rm_singleton_indices(ntuple(Returns(true), Val(ndims(A))), J...)
    unsafe_view(_maybe_reshape_parent(A, index_ndims(J′...)), J′...)
end

#@ base/subarray.jl:230-233
function view(r1::AbstractUnitRange, r2::AbstractUnitRange{<:Integer})
    @_propagate_inbounds_meta
    getindex(r1, r2)
end

#@ base/subarray.jl:234-237
function view(r1::AbstractUnitRange, r2::StepRange{<:Integer})
    @_propagate_inbounds_meta
    getindex(r1, r2)
end

#@ base/subarray.jl:238-241
function view(r1::StepRange, r2::AbstractRange{<:Integer})
    @_propagate_inbounds_meta
    getindex(r1, r2)
end

#@ base/subarray.jl:242-245
function view(r1::StepRangeLen, r2::OrdinalRange{<:Integer})
    @_propagate_inbounds_meta
    getindex(r1, r2)
end

#@ base/subarray.jl:246-249
function view(r1::LinRange, r2::OrdinalRange{<:Integer})
    @_propagate_inbounds_meta
    getindex(r1, r2)
end

#@ base/subarray.jl:252-255
function view(r1::AbstractRange, c::Colon)
    @_propagate_inbounds_meta
    getindex(r1, c)
end

#@ base/subarray.jl:257-260
function unsafe_view(A::AbstractArray, I::Vararg{ViewIndex,N}) where {N}
    @inline
    SubArray(A, I)
end

#@ base/subarray.jl:267-268
unsafe_view(V::SubArray, I::Vararg{ViewIndex,N}) where {N} =
    (@inline; _maybe_reindex(V, I))

#@ base/subarray.jl:269-269
_maybe_reindex(V, I) = (@inline; _maybe_reindex(V, I, I))
