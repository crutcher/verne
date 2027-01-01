# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/subarray.jl:270-271
_maybe_reindex(V, I, ::Tuple{AbstractArray{<:AbstractCartesianIndex}, Vararg{Any}}) =
    (@inline; SubArray(V, I))

#@ base/subarray.jl:273-274
_maybe_reindex(V, I, A::Tuple{AbstractArray{<:AbstractCartesianIndex{1}}, Vararg{Any}}) =
    (@inline; _maybe_reindex(V, I, tail(A)))

#@ base/subarray.jl:275-275
_maybe_reindex(V, I, A::Tuple{Any, Vararg{Any}}) = (@inline; _maybe_reindex(V, I, tail(A)))

#@ base/subarray.jl:276-280
function _maybe_reindex(V, I, ::Tuple{})
    @inline
    @inbounds idxs = to_indices(V.parent, reindex(V.indices, I))
    SubArray(V.parent, idxs)
end

#@ base/subarray.jl:290-290
AbstractZeroDimArray{T} = AbstractArray{T, 0}

#@ base/subarray.jl:292-292
reindex(::Tuple{}, ::Tuple{}) = ()

#@ base/subarray.jl:295-296
reindex(idxs::Tuple{ScalarIndex, Vararg{Any}}, subidxs::Tuple{Vararg{Any}}) =
    (@_propagate_inbounds_meta; (idxs[1], reindex(tail(idxs), subidxs)...))

#@ base/subarray.jl:299-300
reindex(idxs::Tuple{Slice, Vararg{Any}}, subidxs::Tuple{Any, Vararg{Any}}) =
    (@_propagate_inbounds_meta; (subidxs[1], reindex(tail(idxs), tail(subidxs))...))

#@ base/subarray.jl:303-304
reindex(idxs::Tuple{AbstractVector, Vararg{Any}}, subidxs::Tuple{Any, Vararg{Any}}) =
    (@_propagate_inbounds_meta; (idxs[1][subidxs[1]], reindex(tail(idxs), tail(subidxs))...))

#@ base/subarray.jl:307-308
reindex(idxs::Tuple{AbstractMatrix, Vararg{Any}}, subidxs::Tuple{Any, Any, Vararg{Any}}) =
    (@_propagate_inbounds_meta; (idxs[1][subidxs[1], subidxs[2]], reindex(tail(idxs), tail(tail(subidxs)))...))

#@ base/subarray.jl:311-312
reindex(idxs::Tuple{AbstractArray{<:Any,N}, Vararg{Any}}, subidxs::Tuple{Vararg{Any}}) where {N} =
    (@_propagate_inbounds_meta; (idxs[1][subidxs[1:N]...], reindex(tail(idxs), subidxs[N+1:end])...))

#@ base/subarray.jl:316-321
function getindex(V::SubArray{T,N}, I::Vararg{Int,N}) where {T,N}
    @inline
    @boundscheck checkbounds(V, I...)
    @inbounds r = V.parent[reindex(V.indices, I)...]
    r
end

#@ base/subarray.jl:375-375
const _OneBasedRanges = Union{OneTo{Int}, UnitRange{Int}, Slice{OneTo{Int}}, IdentityUnitRange{OneTo{Int}}}

#@ base/subarray.jl:386-391
function setindex!(V::SubArray{T,N}, x, I::Vararg{Int,N}) where {T,N}
    @inline
    @boundscheck checkbounds(V, I...)
    @inbounds V.parent[reindex(V.indices, I)...] = x
    V
end

#@ base/subarray.jl:414-419
function isassigned(V::SubArray{T,N}, I::Vararg{Int,N}) where {T,N}
    @inline
    @boundscheck checkbounds(Bool, V, I...) || return false
    @inbounds r = isassigned(V.parent, reindex(V.indices, I)...)
    r
end

#@ base/subarray.jl:437-437
strides(V::SubArray) = substrides(strides(V.parent), V.indices)

#@ base/subarray.jl:439-439
substrides(strds::Tuple{}, ::Tuple{}) = ()

#@ base/subarray.jl:440-440
substrides(strds::NTuple{N,Int}, I::Tuple{ScalarIndex, Vararg{Any}}) where N = (substrides(tail(strds), tail(I))...,)

#@ base/subarray.jl:441-441
substrides(strds::NTuple{N,Int}, I::Tuple{Slice, Vararg{Any}}) where N = (first(strds), substrides(tail(strds), tail(I))...)

#@ base/subarray.jl:442-442
substrides(strds::NTuple{N,Int}, I::Tuple{AbstractRange, Vararg{Any}}) where N = (first(strds)*Int(step(I[1])), substrides(tail(strds), tail(I))...)

#@ base/subarray.jl:443-444
substrides(strds, I::Tuple{Any, Vararg{Any}}) = throw(ArgumentError(
    LazyString("strides is invalid for SubArrays with indices of type ", typeof(I[1]))))

#@ base/subarray.jl:446-447
compute_stride1(parent::AbstractArray, I::NTuple{N,Any}) where {N} =
    (@inline; compute_stride1(1, fill_to_length(axes(parent), OneTo(1), Val(N)), I))

#@ base/subarray.jl:448-448
compute_stride1(s, inds, I::Tuple{}) = s

#@ base/subarray.jl:449-449
compute_stride1(s, inds, I::Tuple{Vararg{ScalarIndex}}) = s

#@ base/subarray.jl:450-451
compute_stride1(s, inds, I::Tuple{ScalarIndex, Vararg{Any}}) =
    (@inline; compute_stride1(s*Int(length(inds[1])), tail(inds), tail(I)))

#@ base/subarray.jl:452-452
compute_stride1(s, inds, I::Tuple{AbstractRange, Vararg{Any}}) = s * Int(step(I[1]))

#@ base/subarray.jl:453-453
compute_stride1(s, inds, I::Tuple{Slice, Vararg{Any}}) = s

#@ base/subarray.jl:454-454
compute_stride1(s, inds, I::Tuple{Any, Vararg{Any}}) = throw(ArgumentError(LazyString("invalid strided index type ", typeof(I[1]))))

#@ base/subarray.jl:456-456
elsize(::Type{<:SubArray{<:Any,<:Any,P}}) where {P} = elsize(P)

#@ base/subarray.jl:458-458
iscontiguous(A::SubArray) = iscontiguous(typeof(A))

#@ base/subarray.jl:459-459
iscontiguous(::Type{<:SubArray}) = false

#@ base/subarray.jl:463-463
first_index(V::SubArray) = compute_linindex(parent(V), V.indices)

#@ base/subarray.jl:469-470
compute_offset1(parent::AbstractVector, stride1::Integer, I::Tuple{AbstractRange}) =
    (@inline; Int(first(I[1])) - stride1*Int(first(axes1(I[1]))))

#@ base/subarray.jl:476-477
compute_offset1(parent, stride1::Integer, I::Tuple) =
    (@inline; compute_offset1(parent, stride1, find_extended_dims(1, I...), find_extended_inds(I...), I))

#@ base/subarray.jl:478-479
compute_offset1(parent, stride1::Integer, dims::Tuple{Int}, inds::Tuple{Slice}, I::Tuple) =
    (@inline; compute_linindex(parent, I) - stride1*Int(first(axes(parent, dims[1]))))  # index-preserving case

#@ base/subarray.jl:480-481
compute_offset1(parent, stride1::Integer, dims, inds::Tuple{AbstractRange}, I::Tuple) =
    (@inline; compute_linindex(parent, I) - stride1*Int(first(axes1(inds[1])))) # potentially index-offsetting case

#@ base/subarray.jl:482-483
compute_offset1(parent, stride1::Integer, dims, inds, I::Tuple) =
    (@inline; compute_linindex(parent, I) - stride1)

#@ base/subarray.jl:484-488
function compute_linindex(parent, I::NTuple{N,Any}) where N
    @inline
    IP = fill_to_length(axes(parent), OneTo(1), Val(N))
    compute_linindex(Int(first(LinearIndices(parent))), 1, IP, I)
end

#@ base/subarray.jl:489-493
function compute_linindex(f, s, IP::Tuple, I::Tuple{Any, Any, Vararg{Any}})
    @inline
    Δi = Int(first(I[1])) - Int(first(IP[1]))
    compute_linindex(f + Δi*s, s*Int(length(IP[1])), tail(IP), tail(I))
end

#@ base/subarray.jl:494-498
function compute_linindex(f, s, IP::Tuple, I::Tuple{Any})
    @inline
    Δi = Int(first(I[1])) - Int(first(IP[1]))
    f + Δi*s
end

#@ base/subarray.jl:499-499
compute_linindex(f, s, IP::Tuple, I::Tuple{}) = f

#@ base/subarray.jl:501-501
find_extended_dims(dim, ::ScalarIndex, I...) = (@inline; find_extended_dims(dim + 1, I...))

#@ base/subarray.jl:502-502
find_extended_dims(dim, i1, I...) = (@inline; (dim, find_extended_dims(dim + 1, I...)...))

#@ base/subarray.jl:503-503
find_extended_dims(dim) = ()

#@ base/subarray.jl:504-504
find_extended_inds(::ScalarIndex, I...) = (@inline; find_extended_inds(I...))

#@ base/subarray.jl:505-505
find_extended_inds(i1, I...) = (@inline; (i1, find_extended_inds(I...)...))

#@ base/subarray.jl:506-506
find_extended_inds() = ()

#@ base/subarray.jl:523-523
axes(S::SubArray) = (@inline; _indices_sub(S.indices...))

#@ base/subarray.jl:524-524
_indices_sub(::Real, I...) = (@inline; _indices_sub(I...))

#@ base/subarray.jl:525-525
_indices_sub() = ()

#@ base/subarray.jl:526-529
function _indices_sub(i1::AbstractArray, I...)
    @inline
    (axes(i1)..., _indices_sub(I...)...)
end

#@ base/subarray.jl:531-531
axes1(::SubArray{<:Any,0}) = OneTo(1)

#@ base/subarray.jl:532-532
axes1(S::SubArray) = (@inline; _axes1_sub(S.indices...))

#@ base/subarray.jl:533-533
_axes1_sub() = ()

#@ base/subarray.jl:534-534
_axes1_sub(::Real, I...) = (@inline; _axes1_sub(I...))

#@ base/subarray.jl:535-535
_axes1_sub(::AbstractArray{<:Any,0}, I...) = _axes1_sub(I...)

#@ base/subarray.jl:536-539
function _axes1_sub(i1::AbstractArray, I...)
    @inline
    axes1(i1)
end

#@ base/subarray.jl:541-541
has_offset_axes(S::SubArray) = has_offset_axes(S.indices...)

#@ base/subarray.jl:543-545
function replace_in_print_matrix(S::SubArray{<:Any,2,<:AbstractMatrix}, i::Integer, j::Integer, s::AbstractString)
    replace_in_print_matrix(S.parent, to_indices(S.parent, reindex(S.indices, (i,j)))..., s)
end

#@ base/subarray.jl:546-548
function replace_in_print_matrix(S::SubArray{<:Any,1,<:AbstractVector}, i::Integer, j::Integer, s::AbstractString)
    replace_in_print_matrix(S.parent, to_indices(S.parent, reindex(S.indices, (i,)))..., j, s)
end
