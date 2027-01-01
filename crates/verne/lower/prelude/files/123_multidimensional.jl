# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/multidimensional.jl:798-798
index_ndims() = ()

#@ base/multidimensional.jl:802-802
@inline index_dimsum(i1, I...) = (index_dimsum(I...)...,)

#@ base/multidimensional.jl:803-803
@inline index_dimsum(::Colon, I...) = (true, index_dimsum(I...)...)

#@ base/multidimensional.jl:804-804
@inline index_dimsum(::AbstractArray{Bool}, I...) = (true, index_dimsum(I...)...)

#@ base/multidimensional.jl:805-807
@inline function index_dimsum(::AbstractArray{<:Any,N}, I...) where N
    (ntuple(Returns(true), Val(N))..., index_dimsum(I...)...)
end

#@ base/multidimensional.jl:808-808
index_dimsum() = ()

#@ base/multidimensional.jl:811-811
index_lengths() = ()

#@ base/multidimensional.jl:812-812
@inline index_lengths(::Real, rest...) = (1, index_lengths(rest...)...)

#@ base/multidimensional.jl:813-813
@inline index_lengths(A::AbstractArray, rest...) = (length(A), index_lengths(rest...)...)

#@ base/multidimensional.jl:817-817
index_shape() = ()

#@ base/multidimensional.jl:818-818
@inline index_shape(::Real, rest...) = index_shape(rest...)

#@ base/multidimensional.jl:819-819
@inline index_shape(A::AbstractArray, rest...) = (axes(A)..., index_shape(rest...)...)

#@ base/multidimensional.jl:821-821
index_sizes() = ()

#@ base/multidimensional.jl:822-822
@inline index_sizes(::Real, rest...) = index_sizes(rest...)

#@ base/multidimensional.jl:823-823
@inline index_sizes(A::AbstractArray, rest...) = (size(A)..., index_sizes(rest...)...)

#@ base/multidimensional.jl:833-837
struct LogicalIndex{T, A<:AbstractArray{Bool}} <: AbstractVector{T}
    mask::A
    sum::Int
    LogicalIndex{T,A}(mask::A) where {T,A<:AbstractArray{Bool}} = new(mask, count(mask))
end

#@ base/multidimensional.jl:838-838
LogicalIndex(mask::AbstractVector{Bool}) = LogicalIndex{Int, typeof(mask)}(mask)

#@ base/multidimensional.jl:839-839
LogicalIndex(mask::AbstractArray{Bool, N}) where {N} = LogicalIndex{CartesianIndex{N}, typeof(mask)}(mask)

#@ base/multidimensional.jl:840-840
LogicalIndex{Int}(mask::AbstractArray) = LogicalIndex{Int, typeof(mask)}(mask)

#@ base/multidimensional.jl:841-841
size(L::LogicalIndex) = (L.sum,)

#@ base/multidimensional.jl:842-842
collect(L::LogicalIndex) = [i for i in L]

#@ base/multidimensional.jl:850-853
@inline function iterate(L::LogicalIndex{Int})
    r = LinearIndices(L.mask)
    iterate(L, (1, r))
end

#@ base/multidimensional.jl:854-857
@inline function iterate(L::LogicalIndex{<:CartesianIndex})
    r = CartesianIndices(axes(L.mask))
    iterate(L, (1, r))
end

#@ base/multidimensional.jl:858-871
@propagate_inbounds function iterate(L::LogicalIndex, s)
    # We're looking for the n-th true element, using iterator r at state i
    n = s[1]
    n > length(L) && return nothing
    #unroll once to help inference, cf issue #29418
    idx, i = iterate(tail(s)...)::Tuple{Any,Any}
    s = (n+1, s[2], i)
    L.mask[idx] && return (idx, s)
    while true
        idx, i = iterate(tail(s)...)::Tuple{Any,Any}
        s = (n+1, s[2], i)
        L.mask[idx] && return (idx, s)
    end
end

#@ base/multidimensional.jl:873-877
@inline function iterate(L::LogicalIndex{Int,<:BitArray})
    L.sum == 0 && return nothing
    Bc = L.mask.chunks
    return iterate(L, (1, 1, (), @inbounds Bc[1]))
end

#@ base/multidimensional.jl:878-883
@inline function iterate(L::LogicalIndex{<:CartesianIndex,<:BitArray})
    L.sum == 0 && return nothing
    Bc = L.mask.chunks
    irest = ntuple(one, ndims(L.mask)-1)
    return iterate(L, (1, 1, irest, @inbounds Bc[1]))
end

#@ base/multidimensional.jl:899-899
checkbounds(::Type{Bool}, A::AbstractArray, i::LogicalIndex) = checkbounds(Bool, A, i.mask)

#@ base/multidimensional.jl:901-901
checkindex(::Type{Bool}, inds::AbstractUnitRange, i::LogicalIndex) = checkindex(Bool, inds, i.mask)

#@ base/multidimensional.jl:902-902
checkindex(::Type{Bool}, inds::Tuple, i::LogicalIndex) = checkindex(Bool, inds, i.mask)

#@ base/multidimensional.jl:904-905
setindex!(A::Array, X::AbstractArray, I::LogicalIndex{Int}) =
    (@_propagate_inbounds_meta; _setindex!(IndexStyle(A), A, X, I))

#@ base/multidimensional.jl:909-910
checkbounds(::Type{Bool}, A::AbstractArray, i::AbstractArray{Bool}) =
    checkbounds_indices(Bool, axes(A), (i,))

#@ base/multidimensional.jl:912-913
checkbounds(::Type{Bool}, A::AbstractArray, i::AbstractVector{Bool}) =
    checkindex(Bool, eachindex(IndexLinear(), A), i)

#@ base/multidimensional.jl:914-917
@inline function checkbounds_indices(::Type{Bool}, inds::Tuple, I::Tuple{AbstractArray{Bool},Vararg})
    inds1, rest = IteratorsMD.split(inds, Val(ndims(I[1])))
    checkindex(Bool, inds1, I[1]) && checkbounds_indices(Bool, rest, tail(I))
end

#@ base/multidimensional.jl:918-918
checkindex(::Type{Bool}, inds::AbstractUnitRange, I::AbstractVector{Bool}) = axes1(I) == inds

#@ base/multidimensional.jl:919-919
checkindex(::Type{Bool}, inds::AbstractUnitRange, I::AbstractRange{Bool}) = axes1(I) == inds

#@ base/multidimensional.jl:920-920
checkindex(::Type{Bool}, inds::Tuple, I::AbstractArray{Bool}) = _check_boolean_axes(inds, axes(I))

#@ base/multidimensional.jl:921-921
_check_boolean_axes(inds::Tuple, axes::Tuple) = (inds[1] == axes[1]) && _check_boolean_axes(tail(inds), tail(axes))

#@ base/multidimensional.jl:922-922
_check_boolean_axes(::Tuple{}, axes::Tuple) = all(==(OneTo(1)), axes)

#@ base/multidimensional.jl:924-924
ensure_indexable(I::Tuple{}) = ()

#@ base/multidimensional.jl:925-925
@inline ensure_indexable(I::Tuple{Any, Vararg{Any}}) = (I[1], ensure_indexable(tail(I))...)

#@ base/multidimensional.jl:926-926
@inline ensure_indexable(I::Tuple{LogicalIndex, Vararg{Any}}) = (collect(I[1]), ensure_indexable(tail(I))...)

#@ base/multidimensional.jl:930-930
@inline to_indices(A, I::Tuple{Vararg{Union{Integer, CartesianIndex}}}) = to_indices(A, (), I)

#@ base/multidimensional.jl:931-931
_drop_zerodim(I::Tuple{CartesianIndex{0}, Vararg}) = (@inline; _drop_zerodim(tail(I)))

#@ base/multidimensional.jl:934-937
@inline function to_indices(A, inds, I::Tuple{CartesianIndex{N}, Vararg}) where N
    _, indstail = IteratorsMD.split(inds, Val(N))
    (map(Fix1(to_index, A), I[1].I)..., to_indices(A, indstail, tail(I))...)
end

#@ base/multidimensional.jl:939-942
@inline function to_indices(A, inds, I::Tuple{AbstractArray{CartesianIndex{N}}, Vararg}) where N
    _, indstail = IteratorsMD.split(inds, Val(N))
    (to_index(A, I[1]), to_indices(A, indstail, tail(I))...)
end

#@ base/multidimensional.jl:944-947
@inline function to_indices(A, inds, I::Tuple{AbstractArray{Bool, N}, Vararg}) where N
    _, indstail = IteratorsMD.split(inds, Val(N))
    (to_index(A, I[1]), to_indices(A, indstail, tail(I))...)
end

#@ base/multidimensional.jl:949-949
@inline to_indices(A, I::Tuple{AbstractArray{Bool}}) = (_maybe_linear_logical_index(IndexStyle(A), A, I[1]),)

#@ base/multidimensional.jl:950-950
_maybe_linear_logical_index(::IndexStyle, A, i) = to_index(A, i)

#@ base/multidimensional.jl:951-951
_maybe_linear_logical_index(::IndexLinear, A, i) = LogicalIndex{Int}(i)

#@ base/multidimensional.jl:954-955
@inline to_indices(A, inds, I::Tuple{Colon, Vararg}) =
    (uncolon(inds), to_indices(A, Base.safe_tail(inds), tail(I))...)

#@ base/multidimensional.jl:957-957
uncolon(::Tuple{}) = Slice(OneTo(1))

#@ base/multidimensional.jl:958-958
uncolon(inds::Tuple) = Slice(inds[1])

#@ base/multidimensional.jl:966-966
@propagate_inbounds _prechecked_iterate(iter) = iterate(iter)

#@ base/multidimensional.jl:967-967
@propagate_inbounds _prechecked_iterate(iter, state) = iterate(iter, state)

#@ base/multidimensional.jl:969-969
_prechecked_iterate(iter::AbstractUnitRange) = first(iter), first(iter)

#@ base/multidimensional.jl:970-973
function _prechecked_iterate(iter::AbstractUnitRange, i)
    i′ = convert(eltype(iter), i + step(iter))
    return i′, i′
end

#@ base/multidimensional.jl:974-974
_prechecked_iterate(iter::LinearIndices) = first(iter), first(iter)

#@ base/multidimensional.jl:975-978
function _prechecked_iterate(iter::LinearIndices, i)
    i′ = i + 1
    return i′, i′
end

#@ base/multidimensional.jl:979-979
_prechecked_iterate(iter::CartesianIndices) = first(iter), first(iter)

#@ base/multidimensional.jl:980-983
function _prechecked_iterate(iter::CartesianIndices, i::CartesianIndex)
    i′ = IteratorsMD.inc(i.I, iter.indices)
    return i′, i′
end

#@ base/multidimensional.jl:984-984
_prechecked_iterate(iter::SCartesianIndices2) = first(iter), first(iter)

#@ base/multidimensional.jl:991-991
getindex(x::Union{Number,AbstractChar}, ::CartesianIndex{0}) = x

#@ base/multidimensional.jl:992-992
getindex(t::Tuple,  i::CartesianIndex{1}) = getindex(t, i.I[1])

#@ base/multidimensional.jl:997-1000
@inline function _getindex(l::IndexStyle, A::AbstractArray, I::Union{Real, AbstractArray}...)
    @boundscheck checkbounds(A, I...)
    return _unsafe_getindex(l, _maybe_reshape(l, A, I...), I...)
end

#@ base/multidimensional.jl:1002-1002
_maybe_reshape(::IndexLinear, A::AbstractArray, I...) = A

#@ base/multidimensional.jl:1003-1003
_maybe_reshape(::IndexCartesian, A::AbstractVector, I...) = A

#@ base/multidimensional.jl:1004-1004
@inline _maybe_reshape(::IndexCartesian, A::AbstractArray, I...) = __maybe_reshape(A, index_ndims(I...))

#@ base/multidimensional.jl:1005-1005
@inline __maybe_reshape(A::AbstractArray{T,N}, ::NTuple{N,Any}) where {T,N} = A

#@ base/multidimensional.jl:1006-1006
@inline __maybe_reshape(A::AbstractArray, ::NTuple{N,Any}) where {N} = reshape(A, Val(N))
