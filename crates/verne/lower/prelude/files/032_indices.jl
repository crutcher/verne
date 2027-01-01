# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/indices.jl:9-9
Dims{N} = NTuple{N,Int}

#@ base/indices.jl:10-10
DimsInteger{N} = NTuple{N,Integer}

#@ base/indices.jl:11-11
Indices{N} = NTuple{N,AbstractUnitRange}

#@ base/indices.jl:15-15
abstract type IndexStyle end

#@ base/indices.jl:37-37
struct IndexLinear <: IndexStyle end

#@ base/indices.jl:66-66
struct IndexCartesian <: IndexStyle end

#@ base/indices.jl:94-94
IndexStyle(A::AbstractArray) = IndexStyle(typeof(A))

#@ base/indices.jl:95-95
IndexStyle(::Type{Union{}}) = IndexLinear()

#@ base/indices.jl:96-96
IndexStyle(::Type{Union{}}, slurp...) = throw(MethodError(IndexStyle, (Union{}, slurp...)))

#@ base/indices.jl:97-97
IndexStyle(::Type{<:AbstractArray}) = IndexCartesian()

#@ base/indices.jl:98-98
IndexStyle(::Type{<:Array}) = IndexLinear()

#@ base/indices.jl:99-99
IndexStyle(::Type{<:AbstractRange}) = IndexLinear()

#@ base/indices.jl:101-101
IndexStyle(A::AbstractArray, B::AbstractArray) = IndexStyle(IndexStyle(A), IndexStyle(B))

#@ base/indices.jl:102-102
IndexStyle(A::AbstractArray, B::AbstractArray...) = IndexStyle(IndexStyle(A), IndexStyle(B...))

#@ base/indices.jl:103-103
IndexStyle(::IndexLinear, ::IndexLinear) = IndexLinear()

#@ base/indices.jl:104-104
IndexStyle(::IndexStyle, ::IndexStyle) = IndexCartesian()

#@ base/indices.jl:108-108
promote_shape(::Tuple{}, ::Tuple{}) = ()

#@ base/indices.jl:139-142
function promote_shape(a::Tuple{Int,}, b::Tuple{Int,})
    a[1] != b[1] && throw_promote_shape_mismatch(a, b)
    return a
end

#@ base/indices.jl:144-147
function promote_shape(a::Tuple{Int,Int}, b::Tuple{Int,})
    (a[1] != b[1] || a[2] != 1) && throw_promote_shape_mismatch(a, b)
    return a
end

#@ base/indices.jl:149-149
promote_shape(a::Tuple{Int,}, b::Tuple{Int,Int}) = promote_shape(b, a)

#@ base/indices.jl:151-154
function promote_shape(a::Tuple{Int, Int}, b::Tuple{Int, Int})
    (a[1] != b[1] || a[2] != b[2]) && throw_promote_shape_mismatch(a, b)
    return a
end

#@ base/indices.jl:175-186
function promote_shape(a::Dims, b::Dims)
    if length(a) < length(b)
        return promote_shape(b, a)
    end
    for i=1:length(b)
        a[i] != b[i] && throw_promote_shape_mismatch(a, b, i)
    end
    for i=length(b)+1:length(a)
        a[i] != 1 && throw_promote_shape_mismatch(a, nothing, i)
    end
    return a
end

#@ base/indices.jl:188-190
function promote_shape(a::AbstractArray, b::AbstractArray)
    promote_shape(axes(a), axes(b))
end

#@ base/indices.jl:192-203
function promote_shape(a::Indices, b::Indices)
    if length(a) < length(b)
        return promote_shape(b, a)
    end
    for i=1:length(b)
        a[i] != b[i] && throw_promote_shape_mismatch(a, b, i)
    end
    for i=length(b)+1:length(a)
        a[i] != 1:1 && throw_promote_shape_mismatch(a, nothing, i)
    end
    return a
end

#@ base/indices.jl:205-212
function throw_setindex_mismatch(X, I)
    @noinline
    if length(I) == 1
        throw(DimensionMismatch("tried to assign $(length(X)) elements to $(I[1]) destinations"))
    else
        throw(DimensionMismatch("tried to assign $(dims2string(size(X))) array to $(dims2string(I)) destination"))
    end
end

#@ base/indices.jl:214-215
setindex_shape_check(X::AbstractArray, i::Integer) =
    (length(X)==i || throw_setindex_mismatch(X, (i,)))

#@ base/indices.jl:217-217
_shapes_match(::Tuple{}, ::Tuple{}) = true

#@ base/indices.jl:218-218
_shapes_match(a::Tuple, ::Tuple{}) = all(isone, a)

#@ base/indices.jl:219-219
_shapes_match(::Tuple{}, b::Tuple) = all(isone, b)

#@ base/indices.jl:220-220
_shapes_match(a::Tuple, b::Tuple) = first(a) == first(b) && _shapes_match(tail(a), tail(b))

#@ base/indices.jl:222-225
function setindex_shape_check(X::AbstractArray, shape::Tuple{Vararg{Integer}})
    matches = (ndims(X) == 1 || length(shape) == 1) ? length(X) == prod(shape) : _shapes_match(size(X), shape)
    matches || throw_setindex_mismatch(X, shape)
end

#@ base/indices.jl:227-228
setindex_shape_check(::Any, ::Tuple) =
    throw(ArgumentError("indexed assignment with a single value to possibly many locations is not supported; perhaps use broadcasting `.=` instead?"))

#@ base/indices.jl:243-243
to_index(A, i) = to_index(i)

#@ base/indices.jl:247-247
to_index(A::Array, i::UInt) = reinterpret(Int, i)

#@ base/indices.jl:258-258
to_index(i::Integer) = convert(Int,i)::Int

#@ base/indices.jl:259-259
to_index(i::Bool) = throw(ArgumentError("invalid index: $i of type Bool"))

#@ base/indices.jl:260-260
to_index(I::AbstractArray{Bool}) = LogicalIndex(I)

#@ base/indices.jl:261-261
to_index(I::AbstractArray) = I

#@ base/indices.jl:262-262
to_index(I::AbstractArray{Union{}}) = I

#@ base/indices.jl:263-264
to_index(I::AbstractArray{<:Union{AbstractArray, Colon}}) =
    throw(ArgumentError(LazyString("invalid index: ", limitrepr(I), " of type ", typeof(I))))

#@ base/indices.jl:265-265
to_index(::Colon) = throw(ArgumentError("colons must be converted by to_indices(...)"))

#@ base/indices.jl:266-266
to_index(i) = throw(ArgumentError(LazyString("invalid index: ", limitrepr(i), " of type ", typeof(i))))

#@ base/indices.jl:310-310
to_indices(A, I::Tuple) = (@inline; _to_indices(A, _drop_zerodim(I), I))

#@ base/indices.jl:311-311
to_indices(A, I::Tuple{Any}) = (@inline; to_indices(A, (eachindex(IndexLinear(), A),), I))

#@ base/indices.jl:312-312
_to_indices(A, ::Tuple, I::Tuple) = (@inline; to_indices(A, axes(A), I))

#@ base/indices.jl:313-313
_to_indices(A, J::Tuple{Any}, ::Tuple) = (@inline; to_indices(A, J))

#@ base/indices.jl:314-314
_drop_zerodim(::Tuple{}) = ()

#@ base/indices.jl:315-315
_drop_zerodim(I::Tuple) = (@inline; (I[1], _drop_zerodim(tail(I))...))

#@ base/indices.jl:318-318
to_indices(A, I::Tuple{}) = ()

#@ base/indices.jl:319-319
to_indices(A, I::Tuple{Vararg{Int}}) = I

#@ base/indices.jl:320-320
to_indices(A, I::Tuple{Vararg{Integer}}) = (@inline; to_indices(A, (), I))

#@ base/indices.jl:321-321
to_indices(A, inds, ::Tuple{}) = ()

#@ base/indices.jl:322-323
to_indices(A, inds, I::Tuple{Any, Vararg}) =
    (@inline; (to_index(A, I[1]), to_indices(A, safe_tail(inds), tail(I))...))

#@ base/indices.jl:337-339
struct Slice{T<:AbstractUnitRange} <: AbstractUnitRange{Int}
    indices::T
end

#@ base/indices.jl:340-340
Slice(S::Slice) = S

#@ base/indices.jl:341-341
Slice{T}(S::Slice) where {T<:AbstractUnitRange} = Slice{T}(T(S.indices))

#@ base/indices.jl:343-343
axes(S::Slice) = (axes1(S),)

#@ base/indices.jl:344-344
axes1(S::Slice) = IdentityUnitRange(S.indices)

#@ base/indices.jl:347-347
first(S::Slice) = first(S.indices)

#@ base/indices.jl:348-348
last(S::Slice) = last(S.indices)

#@ base/indices.jl:349-349
size(S::Slice) = (length(S.indices),)

#@ base/indices.jl:350-350
getindex(S::Slice, i::Integer) = (@inline; @boundscheck checkbounds(S, i); convert(eltype(S), i))

#@ base/indices.jl:351-351
getindex(S::Slice, i::Bool) = throw(ArgumentError("invalid index: $i of type Bool"))

#@ base/indices.jl:352-352
getindex(S::Slice, i::AbstractUnitRange{<:Integer}) = (@inline; @boundscheck checkbounds(S, i); i)

#@ base/indices.jl:353-353
getindex(S::Slice, i::StepRange{<:Integer}) = (@inline; @boundscheck checkbounds(S, i); i)

#@ base/indices.jl:355-355
iterate(S::Slice, s...) = iterate(S.indices, s...)

#@ base/indices.jl:364-366
struct IdentityUnitRange{T<:AbstractUnitRange} <: AbstractUnitRange{Int}
    indices::T
end

#@ base/indices.jl:367-367
IdentityUnitRange(S::IdentityUnitRange) = S

#@ base/indices.jl:368-368
IdentityUnitRange{T}(S::IdentityUnitRange) where {T<:AbstractUnitRange} = IdentityUnitRange{T}(T(S.indices))

#@ base/indices.jl:371-371
axes(S::IdentityUnitRange) = (axes1(S),)

#@ base/indices.jl:372-372
axes1(S::IdentityUnitRange) = S

#@ base/indices.jl:375-375
first(S::IdentityUnitRange) = first(S.indices)

#@ base/indices.jl:376-376
last(S::IdentityUnitRange) = last(S.indices)

#@ base/indices.jl:377-377
size(S::IdentityUnitRange) = (length(S.indices),)

#@ base/indices.jl:378-378
unsafe_length(S::IdentityUnitRange) = unsafe_length(S.indices)

#@ base/indices.jl:379-379
getindex(S::IdentityUnitRange, i::Integer) = (@inline; @boundscheck checkbounds(S, i); convert(eltype(S), i))

#@ base/indices.jl:380-380
getindex(S::IdentityUnitRange, i::Bool) = throw(ArgumentError("invalid index: $i of type Bool"))

#@ base/indices.jl:381-385
function getindex(S::IdentityUnitRange, i::AbstractUnitRange{<:Integer})
    @inline
    @boundscheck checkbounds(S, i)
    return convert(AbstractUnitRange{eltype(S)}, i)
end

#@ base/indices.jl:386-390
function getindex(S::IdentityUnitRange, i::AbstractUnitRange{Bool})
    @inline
    @boundscheck checkbounds(S, i)
    range(first(i) ? first(S) : last(S), length = last(i))
end

#@ base/indices.jl:391-395
function getindex(S::IdentityUnitRange, i::StepRange{<:Integer})
    @inline
    @boundscheck checkbounds(S, i)
    return convert(AbstractRange{eltype(S)}, i)
end

#@ base/indices.jl:396-400
function getindex(S::IdentityUnitRange, i::StepRange{Bool})
    @inline
    @boundscheck checkbounds(S, i)
    range(first(i) ? first(S) : last(S), length = count(i), step = Int(step(i)))
end

#@ base/indices.jl:418-418
iterate(S::IdentityUnitRange, s...) = iterate(S.indices, s...)

#@ base/indices.jl:477-479
struct LinearIndices{N,R<:NTuple{N,AbstractUnitRange{Int}}} <: AbstractArray{Int,N}
    indices::R
end

#@ base/indices.jl:483-483
LinearIndices(::Tuple{}) = LinearIndices{0,typeof(())}(())

#@ base/indices.jl:484-485
LinearIndices(inds::NTuple{N,AbstractUnitRange{<:Integer}}) where {N} =
    LinearIndices(map(r->convert(AbstractUnitRange{Int}, r), inds))

#@ base/indices.jl:486-487
LinearIndices(inds::NTuple{N,Union{<:Integer,AbstractUnitRange{<:Integer}}}) where {N} =
    LinearIndices(map(_convert2ind, inds))

#@ base/indices.jl:490-490
_convert2ind(i::Integer) = oneto(i)
